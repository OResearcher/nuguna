"""Per-call reading/research permissions; never persisted to model settings."""

from ..study.mcp_server import TOOLS as MCP_TOOLS, tools as _study_tools


def mcp_names(kit: dict) -> tuple[str, ...]:
    """Allow only study tools declared for this launch."""
    offered = _study_tools(kit.get("env") or {})
    if "defs" not in kit:
        return offered
    names = {d["name"] for d in kit["defs"]}
    return tuple(name for name in offered if name in names)


READ_TOOLS = "Read,Glob,Grep,WebSearch,WebFetch"
DENIED_TOOLS = "Bash,Write,Edit,MultiEdit,NotebookEdit,Agent,Task"
_RESEARCH_PROMPT = (
    "\n\nYou may read and search the paper files and use available web search/fetch tools "
    "when the question needs external sources. Cite source URLs for web claims and "
    "distinguish them from the paper. If a tool is unavailable, say so; never pretend "
    "to have searched."
)
RESEARCH_PROMPT = _RESEARCH_PROMPT + " Do not modify files or run commands."
CODEX_RESEARCH_PROMPT = _RESEARCH_PROMPT + (
    " When needed to verify the original text, you may use read-only commands such as rg or jq "
    "to inspect `paper.json` and `extract/page-*.txt` in the current paper directory. "
    "Do not modify files or run commands for other purposes."
)


def for_chat(cfg: dict) -> dict:
    from .engines import for_translation
    out = for_translation(cfg)
    engine = cfg.get("engine")
    if engine and engine != "openai":
        out[engine] = {**out.get(engine, {}), "_chat": True}
    return out


def opencode_permissions(chat: bool) -> dict:
    permissions = {"*": "deny"}
    if chat:
        permissions.update({tool: "allow" for tool in ("read", "glob", "grep", "list", "websearch", "webfetch")})
    return permissions
