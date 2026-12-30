"""Session-local verification and correction. Session.call serializes these transitions."""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field

from . import learning, runtime

MAX_REPAIRS = 2


def _identity(work):
    return work["language"], hashlib.sha256(work["source"].encode("utf-8")).digest()


@dataclass
class _Mismatch:
    cases: list
    language: str
    base: str | None
    tried: set[str] = field(default_factory=set)
    attempts: int = 0


class RepairLoop:
    """A correction always reuses the failed examples and the normal workspace approval."""

    def __init__(self):
        self.pending: _Mismatch | None = None
        self.stopped = False
        self.crashes = 0
        self.revised: dict[tuple[str, bytes], str] = {}
        self.general: set[tuple[str, bytes]] = set()  # Verified sources that may be learned.

    def _stop(self):
        self.pending = None
        self.revised.clear()
        self.general.clear()
        self.stopped = True

    def _prepare(self, work):
        action = work["action"]
        if action in ("list", "suggest"):
            return work
        if self.stopped:
            raise runtime.Error("Program attempts have ended for this session. Use built-in board tools.")
        if self.pending:
            if action != "repair":
                raise runtime.Error("Use repair with corrected source and the original language, or use built-in board tools.")
            attempt = self.pending
            if work["language"] != attempt.language:
                raise runtime.Error("Repair must use the original language")
            source = work["source"].strip()
            if source in attempt.tried:
                raise runtime.Error("This source was already checked. Supply a correction.")
            attempt.tried.add(source)
            attempt.attempts += 1
            return {**work, "action": "verify", "cases": attempt.cases}
        if action == "repair":
            raise runtime.Error("Repair requires a pending verification mismatch")
        if action == "learn" and _identity(work) not in self.general:
            raise runtime.Error(f"learn needs this exact source, reading inputData, to pass verify with at least "
                                f"{learning.MIN_INPUTS} different inputs first. Learning is optional; continue the answer.")
        if action in ("save", "learn") and self.revised:
            base = self.revised.get(_identity(work))
            if base:
                if work.get("baseId", base) != base:
                    raise runtime.Error("Save the correction against the original tool")
                kept = {**work, "baseId": base}
                return {**kept, "requireVerified": True} if action == "save" else kept
        return work

    def execute(self, request, dispatch, note):
        work = self._prepare(request)
        verifying = work["action"] == "verify"
        retry = False
        if verifying:
            if "source" in work:
                self.general.discard(_identity(work))
            note(caseCount=len(work["cases"]), attempt=self.pending.attempts if self.pending else 0)
        try:
            response = dispatch(work)
            if isinstance(response, dict) and response.get("blocked") is True:
                if work["action"] != "learn":  # Learning is a bonus; its refusal must not end calculations.
                    self._stop()
                raise runtime.Error(response.get("text") or "Program permission denied")
            # A saved tool is known to work, so a crash means the example had the wrong shape.
            if verifying and work.get("toolId") and isinstance(response, dict) and response.get("crashed") is True:
                self.crashes += 1
                retry = self.crashes <= MAX_REPAIRS
            # The session shortens a plain run itself, after taking out a picture.
            text = runtime.result(response, structured=work["action"] == "run")
            if work["action"] == "save" and self.revised:
                self.revised.pop(_identity(work), None)
            if not verifying:
                return text
            report = runtime.verification_report(text, len(work["cases"]))
            if report["failedCase"] is None:
                if self.pending and self.pending.base:
                    self.revised[_identity(work)] = self.pending.base
                if "source" in work and learning.general(work["source"], work["cases"]):
                    self.general.add(_identity(work))
                self.pending = None
                return text
            if self.pending is None:
                language = work.get("language") or response.get("language")
                if language not in runtime.LANGUAGES:
                    raise runtime.Error("Missing verification language")
                self.pending = _Mismatch(work["cases"], language, work.get("toolId"))
                if "source" in work:
                    self.pending.tried.add(work["source"].strip())
            remaining = MAX_REPAIRS - self.pending.attempts
            note(failedCase=report["failedCase"])
            report.update(repairsLeft=remaining, language=self.pending.language,
                          nextAction="repair" if remaining else "use_board_tools")
            if not remaining:
                self._stop()
            return json.dumps(report, ensure_ascii=False)
        except Exception:
            # Cancellation, malformed responses and execution failures are never mismatches.
            if verifying and not retry:
                self._stop()
            raise
