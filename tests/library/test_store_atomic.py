import json
import os
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from easyread.library import store


class WriteJsonAtomicTest(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp())
        self.target = self.dir / "pdf-xrefs.json"

    def leftovers(self):
        return [p.name for p in self.dir.iterdir() if p.name.endswith(".tmp")]

    def test_concurrent_writes_in_one_clock_tick_do_not_collide(self):
        # 时钟停在同一刻：旧实现按时间命名，线程会共用临时文件
        errors = []
        with patch.object(store.time, "monotonic_ns", return_value=5592984000000):
            for _ in range(20):
                barrier = threading.Barrier(4)

                def write(n):
                    barrier.wait()
                    try:
                        store.write_json_atomic(self.target, {"n": n, "links": list(range(500))})
                    except OSError as e:
                        errors.append(e)

                threads = [threading.Thread(target=write, args=(n,)) for n in range(4)]
                for t in threads:
                    t.start()
                for t in threads:
                    t.join()
        self.assertEqual(errors, [])
        self.assertEqual(self.leftovers(), [])
        self.assertIn(json.loads(self.target.read_text(encoding="utf-8"))["n"], range(4))

    def test_each_call_gets_its_own_temp_file(self):
        seen = []
        real_replace = store.os.replace

        def record(src, dst):
            seen.append(Path(src).name)
            real_replace(src, dst)

        with patch.object(store.time, "monotonic_ns", return_value=1), \
                patch.object(store.os, "replace", side_effect=record):
            for n in range(5):
                store.write_json_atomic(self.target, {"n": n})
        self.assertEqual(len(set(seen)), 5)
        prefix = f".pdf-xrefs.json.{os.getpid()}.{threading.get_ident()}."
        self.assertTrue(all(name.startswith(prefix) and name.endswith(".tmp") for name in seen))
        self.assertEqual(json.loads(self.target.read_text(encoding="utf-8")), {"n": 4})

    def test_failed_write_removes_temp_file_and_keeps_target(self):
        store.write_json_atomic(self.target, {"ok": True})
        with self.assertRaises(TypeError):
            store.write_json_atomic(self.target, {"bad": object()})
        self.assertEqual(self.leftovers(), [])
        self.assertEqual(json.loads(self.target.read_text(encoding="utf-8")), {"ok": True})

    @unittest.skipIf(os.name == "nt", "POSIX 权限位")
    def test_written_file_follows_umask(self):
        old = os.umask(0o022)
        os.umask(old)
        store.write_json_atomic(self.target, {"ok": True})
        self.assertEqual(self.target.stat().st_mode & 0o777, 0o666 & ~old)


if __name__ == "__main__":
    unittest.main()
