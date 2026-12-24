"""设置页的保存类接口（POST）。server.py 按路径转过来，每个函数收请求体、返回要回给页面的 JSON。"""
from __future__ import annotations

from urllib.parse import urlsplit

from ..chat import answer_styles, chat_models
from ..app import config, prefs
from ..app.api_keys import resolve, saved_keys
from ..engines import catalog, engines, wires
from ..translate import langs, instructions, prompt_style
from ..app.i18n import tr


def save_config(patch: dict) -> dict:
    patch.pop("answer_prompts", None)  # Template changes use their own endpoint.
    patch.pop("translation_prompt_default", None)
    patch.pop("translation_prompt_effective", None)
    patch.pop("target_choice", None)  # 读配置时算出来的，不存
    patch.pop("translation_extra", None)  # Task-only instructions must never become global.
    if "translation_prompt" in patch:
        patch["translation_prompt"] = prompt_style.validate(patch["translation_prompt"])
    if "translate_figure_text" in patch and type(patch["translate_figure_text"]) is not bool:
        raise ValueError("translate_figure_text must be a boolean")
    if "translation_instructions" in patch:
        patch["translation_instructions"] = instructions.validate(patch["translation_instructions"])
    patch.pop("library_dir", None)
    if "page_cap" in patch and (type(patch["page_cap"]) is not int or patch["page_cap"] < 0):
        raise ValueError(tr("页数确认上限必须是非负整数"))
    if "paper_concurrency" in patch and (type(patch["paper_concurrency"]) is not int
                                         or not 1 <= patch["paper_concurrency"] <= 4):
        raise ValueError(tr("同时翻译的论文数必须是 1 到 4 的整数"))
    if "target" in patch:
        patch["target"] = langs.choice(patch["target"])
    if isinstance(patch.get("openai"), dict):
        patch["openai"] = config.with_key(patch["openai"])
    if "figure_images" in patch:
        options = patch["figure_images"]
        if not isinstance(options, dict):
            raise ValueError("figure_images must be an object")
        if "enabled" in options and type(options["enabled"]) is not bool:
            raise ValueError("figure_images.enabled must be a boolean")
        if "provider" in options and options["provider"] not in ("codex", "api"):
            raise ValueError("figure_images.provider must be codex or api")
        for key in ("base_url", "api_key", "model"):
            if key in options:
                if not isinstance(options[key], str):
                    raise ValueError(f"figure_images.{key} must be a string")
                options[key] = options[key].strip()
        if options.get("base_url"):
            url = urlsplit(options["base_url"])
            if url.scheme not in ("http", "https") or not url.netloc or url.username or url.password:
                raise ValueError(tr("译图接口地址必须是 HTTP 或 HTTPS 地址"))
        if "timeout" in options and (type(options["timeout"]) is not int or options["timeout"] <= 0):
            raise ValueError("figure_images.timeout must be a positive integer")
        patch["figure_images"] = config.with_key(options, "figure_images")
    return {"config": config.public(config.save(patch))}


def save_answer_template(body: dict) -> dict:
    """템플릿을 만들고 고치고 지운다. action="default" 는 그 모드（mode）에서 새 대화를 시작할 때의 방식을 정한다."""
    action = body.get("action", "create")
    key = body.get("id")
    if action == "default":
        return _default_style(body.get("mode"), key)
    if action not in ("create", "update", "delete") or not answer_styles.custom_id(key):
        raise ValueError(tr("无效的回答方式"))
    row = None if action == "delete" else answer_styles.template(body)
    with config.write_lock:
        saved = answer_styles.settings(config.load()["answer_prompts"])
        entries = {t["id"]: t for t in saved["templates"]}
        existing = entries.get(key)
        if existing == row:
            return saved
        if (action == "create" and existing is not None) or (action == "update" and existing is None):
            raise ValueError(tr("模板已变更，请重新打开模板管理"))
        previous = body.get("previous")
        if action != "create" and "previous" in body and (previous and {"where": answer_styles.BOTH, **previous}) != existing:
            raise ValueError(tr("模板已变更，请重新打开模板管理"))
        if action == "delete":
            del entries[key]
        else:
            entries[key] = row
        return _save_styles({**saved, "templates": list(entries.values())})


def _default_style(mode, key) -> dict:
    if mode not in answer_styles.MODES:
        raise ValueError(tr("无效的回答方式"))
    with config.write_lock:
        saved = answer_styles.settings(config.load()["answer_prompts"])
        saved["defaults"][mode] = answer_styles.parse(key, mode)
        return _save_styles(saved)


def _save_styles(saved: dict) -> dict:
    saved = answer_styles.settings(saved)  # 없어졌거나 그 모드에서 못 쓰게 된 템플릿이 기본값이면 여기서 돌아간다
    config.save({"answer_prompts": saved})
    return saved


def save_chat_models(body: dict) -> dict:
    """保存“问 AI”的名单和默认模型；或面板里只改默认。"""
    patch = {}
    if "models" in body:
        patch["models"] = chat_models.sanitize(body["models"])
    if body.get("default"):
        patch["default"] = str(body["default"])
    if "study" in body:  # 문제집 AI: 같은 요청의 새 목록이 있으면 그 목록 기준으로 정리
        ids_from = patch.get("models") or chat_models.models(config.load())
        patch["study"] = chat_models.study_of({"chat": {"models": ids_from, "study": body["study"]}})
    full = {"chat": patch}
    if isinstance(body.get("keys"), dict):  # 设置里给某家 API 填的 Key，和翻译那边共用
        keys = saved_keys(config.load()["openai"])
        keys.update({str(k): str(v).strip() for k, v in body["keys"].items() if v and not str(v).startswith("••••")})
        full["openai"] = {"keys": keys}
    config.save(full)
    return chat_models.listing(config.load())


def test_engine(body: dict) -> dict:
    cfg = config.load()
    if body.get("engine"):
        cfg["engine"] = body["engine"]
    return engines.test(cfg)


def _source(body: dict, cfg: dict) -> dict:
    """页面选的来源：{engine} 或 {engine: "openai", preset, connection, base_url, api, api_key}；Key 留空或打码时用已存的。"""
    engine = str(body.get("engine") or "")
    if engine not in (*engines.CLI_ENGINES, "openai"):
        raise ValueError("Unknown model source")
    if engine != "openai":
        return {"engine": engine}
    out = {"engine": engine, **{k: str(body.get(k) or "").strip() for k in ("preset", "connection", "base_url", "api", "api_key")}}
    if out["base_url"] and urlsplit(out["base_url"]).scheme not in ("http", "https"):
        raise ValueError(tr("填有效的 HTTP 或 HTTPS 接口地址"))
    out["api"] = out["api"] or wires.guess(out["base_url"])
    if not out["api_key"] or out["api_key"].startswith("••••"):
        out["api_key"] = resolve(cfg["openai"], out["preset"], out["base_url"], out["connection"])
    return out


def model_catalog(body: dict) -> dict:
    """添加模型时的名单：这个来源能选哪些模型，各能做什么。"""
    cfg = config.load()
    source = _source(body, cfg)
    return {**catalog.listing(source, cfg, bool(body.get("fresh"))), "api": source.get("api", "")}


def check_model(body: dict) -> dict:
    """“确认连接”：真的问一句，顺便看它能不能看图。"""
    cfg = config.load()
    source, model = _source(body, cfg), str(body.get("model") or "").strip()
    engine = cfg["engine"] = source["engine"]
    call = {k: str(body.get("call_" + k) or "").strip() or v for k, v in source.items() if k in ("base_url", "api")}
    cfg[engine] = {**cfg[engine], **source, **call, "model": model, "reasoning_effort": str(body.get("reasoning_effort") or ""),
                   "service_tier": str(body.get("service_tier") or "")}
    return catalog.check(cfg, source, model)


def forget_connection(body: dict) -> dict:
    connection = str(body.get("connection") or "")
    if not connection:
        raise ValueError("connection is required")
    if any(m.get("connection") == connection for m in chat_models.models(config.load())):
        raise ValueError(tr("还有模型在用这个连接，先删除那些模型。"))
    return {"config": config.public(config.forget_connection(connection))}


def reset_settings(body: dict) -> dict:
    """设置页“恢复默认”：translation 只还原翻译设置，all 再清掉界面偏好、译文语言改回跟着界面语言。模型、Key、文献库位置和界面语言不动。"""
    scope = body.get("scope")
    if scope not in ("translation", "all"):
        raise ValueError("scope must be 'translation' or 'all'")
    cfg = config.reset(config.RESET_ALL if scope == "all" else config.RESET_TRANSLATION)
    out = {"config": config.public(cfg)}
    if scope == "all":
        out["prefs"] = prefs.reset()
    return out


POST = {"/api/config": save_config, "/api/chat/models": save_chat_models,
        "/api/chat/templates": save_answer_template, "/api/settings/reset": reset_settings,
        "/api/config/test": test_engine, "/api/models/catalog": model_catalog, "/api/models/check": check_model, "/api/models/forget": forget_connection}
