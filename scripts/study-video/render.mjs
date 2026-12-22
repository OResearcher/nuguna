// 사용자가 선택한 해설들의 영상을 자막과 함께 한 파일로 묶는다.
import {bundle} from '@remotion/bundler';
import {renderMedia, selectComposition} from '@remotion/renderer';
import {mkdtemp, copyFile, readFile, rm, stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename, dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const [output, ...lessons] = process.argv.slice(2);
if (!output?.endsWith('.mp4') || !lessons.length || lessons.length > 20)
  throw Error('npm run render -- output.mp4 study/lessons/p012-01.json [more.json ...]');
if (await stat(output).catch(() => null)) throw Error('Output already exists');
const publicDir = await mkdtemp(join(tmpdir(), 'study-clips-'));
try {
  const clips = [];
  for (const path of lessons) {
    const lesson = JSON.parse(await readFile(path, 'utf8'));
    const film = lesson.scenes.find(s => s.id === 'film');
    const r = film?.fig?.render;
    if (r?.state !== 'done' || !/^[\w-]+\.mp4$/.test(r.file) || !Number.isFinite(r.dur) || r.dur <= 0 || r.dur > 600)
      throw Error('Missing or invalid rendered video in ' + basename(path));
    const file = clips.length + '.mp4';
    await copyFile(resolve(dirname(path), '../media', r.file), join(publicDir, file));
    clips.push({file, frames: Math.ceil(30 * r.dur), title: film.title, cues: r.cues || [], sections: r.sections || []});
  }
  const serveUrl = await bundle({entryPoint: fileURLToPath(new URL('movie.jsx', import.meta.url)), publicDir});
  const options = {serveUrl, inputProps: {clips}, browserExecutable: process.env.STUDY_CHROME || null};
  const composition = await selectComposition({...options, id: 'Study'});
  await renderMedia({...options, composition, codec: 'h264', concurrency: 2, outputLocation: resolve(output), overwrite: false});
} finally {
  await rm(publicDir, {recursive: true, force: true});
}
