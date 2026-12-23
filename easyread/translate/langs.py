"""译文语言：论文翻成哪种语言。默认跟着界面语言（AUTO）；设置里可以选定一种，每篇论文第一次翻译时记下当时的语言。

数据格式不变：译文仍然存在 zh / caption_zh / title_zh 这些字段里，字段名只是历史叫法。
"""
from __future__ import annotations

# 代码 → (界面上显示的名字, 提示词里怎么称呼, 英文名)
TARGETS = {
    "zh": ("简体中文", "中文", "Chinese"),  # i18n-ok 语言名
    "zh-Hant": ("繁體中文", "繁体中文（正體中文）", "Traditional Chinese"),  # i18n-ok
    "en": ("English", "英文（English）", "English"),  # i18n-ok 原文可能是任何语言，见 prompts.py 的 _EN
    "ja": ("日本語", "日语（日本語）", "Japanese"),  # i18n-ok
    "ko": ("한국어", "韩语（한국어）", "Korean"),  # i18n-ok
    "es": ("Español", "西班牙语（Español）", "Spanish"),  # i18n-ok
    "fr": ("Français", "法语（Français）", "French"),  # i18n-ok
    "de": ("Deutsch", "德语（Deutsch）", "German"),  # i18n-ok
    "it": ("Italiano", "意大利语（Italiano）", "Italian"),  # i18n-ok
}
DEFAULT = "zh"
AUTO = "auto"  # 设置里的默认：跟着界面语言（韩文界面译成韩文、繁体界面译成繁体……），换界面语言就跟着换


def valid(code: str | None) -> str:
    return code if code in TARGETS else DEFAULT


def choice(code: str | None) -> str:
    """设置里存的那一项：具体语言，或 auto。认不出的当成 auto。"""
    return code if code == AUTO or code in TARGETS else AUTO


def of_ui(ui_lang: str) -> str:
    """跟着界面语言时实际译成的语言。界面语言（简繁中文、英文、韩文）都在 TARGETS 里。"""
    return valid(ui_lang)


def of_paper(meta: dict | None, cfg: dict | None = None) -> str:
    """这篇论文的译文语言：翻过的用当时记下的，没翻过的用设置里的。"""
    meta = meta or {}
    if meta.get("target") in TARGETS:
        return meta["target"]
    if meta.get("title_zh"):  # 1.3 以前译的论文没记语言，都是中文
        return DEFAULT
    if cfg is None:
        from ..app import config
        cfg = config.load()
    return valid(cfg.get("target"))


def remember(ws, code: str | None) -> None:
    """导入时选了译文语言：记到这篇论文上。已经有译文的论文不改，免得一篇里混两种语言。"""
    if code not in TARGETS:
        return

    def apply(paper):
        meta = paper.setdefault("meta", {})
        if not meta.get("target") and not any(b.get("zh") or b.get("caption_zh") for b in paper.get("blocks", [])):
            meta["target"] = code
    ws.update("paper", apply)


def chinese(code: str | None) -> bool:
    """简体、繁体都按中文写提示词（中文标点、短标题按字数），繁体再加一条用字要求。"""
    return valid(code) in ("zh", "zh-Hant")


def prompt_name(code: str) -> str:
    return TARGETS[valid(code)][1]


def listing() -> list[dict]:
    return [{"id": k, "name": v[0]} for k, v in TARGETS.items()]


def reply_name(meta: dict | None) -> str:
    """reply_lang 과 같은 언어를 그 언어의 제 이름（한국어, English）으로. 한국어로 쓴 지시문에 넣는다."""
    meta = meta or {}
    if meta.get("target") in TARGETS:
        return TARGETS[meta["target"]][0]
    if meta.get("title_zh"):
        return TARGETS[DEFAULT][0]
    from ..app import i18n
    return TARGETS[valid(i18n.lang())][0]


def reply_lang(meta: dict | None) -> str:
    """问 AI、整理笔记用什么语言回答：论文翻过就用译文语言，没翻过跟界面语言。提示词里的称呼。"""
    meta = meta or {}
    if meta.get("target") in TARGETS:
        return prompt_name(meta["target"])
    if meta.get("title_zh"):  # 1.3 以前译的论文没记语言，都是中文
        return "中文"  # i18n-ok 提示词
    from ..app import i18n
    return prompt_name(i18n.lang())
