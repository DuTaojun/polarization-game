#!/usr/bin/env python3
"""把当前项目上传到 GitHub，用 API 上传，不需要 git push。

为什么有这个脚本：
本机连不上 github.com:443（git push/clone 都失败），但 api.github.com 可用。
这个脚本只走 api.github.com，用 GitHub REST API 建仓库、传文件、提交。

Token 从哪里来：
运行时会提示你输入 Personal Access Token（输入时不显示），只勾 repo 权限即可。
也可以先设置环境变量 GITHUB_TOKEN，脚本会优先读它。
Token 不会被写进任何文件，也不会打印出来。用完建议去 GitHub 设置里撤销。

怎么运行：
    python scripts/upload_to_github.py

如果仓库已存在，脚本会在此基础上新增一个提交，不会覆盖历史。
"""

import base64
import getpass
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

API = "https://api.github.com"
PROJECT_DIR = Path(__file__).resolve().parent.parent
EXCLUDED_DIRS = {".git", "__pycache__", ".idea", ".vscode", "node_modules"}
EXCLUDED_FILES = {".DS_Store", "Thumbs.db", "desktop.ini"}
COMMIT_MESSAGE = "Day 1: add polarizer physics and self-check tests"


class ApiError(RuntimeError):
    def __init__(self, method, path, code, detail):
        super().__init__(f"{method} {path} 失败：HTTP {code}\n{detail[:800]}")
        self.code = code


def call(method, path, token, payload=None):
    url = API + path
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    request = urllib.request.Request(url, data=data, method=method)
    request.add_header("Accept", "application/vnd.github+json")
    request.add_header("X-GitHub-Api-Version", "2022-11-28")
    request.add_header("Authorization", f"Bearer {token}")
    request.add_header("User-Agent", "polarization-game-uploader")
    if data is not None:
        request.add_header("Content-Type", "application/json")

    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            body = response.read().decode("utf-8")
            return json.loads(body) if body else None
    except urllib.error.HTTPError as error:
        detail = error.read().decode("utf-8", "replace")
        raise ApiError(method, path, error.code, detail) from error


def collect_files():
    result = []
    for path in sorted(PROJECT_DIR.rglob("*")):
        if not path.is_file():
            continue
        relative = path.relative_to(PROJECT_DIR)
        if any(part in EXCLUDED_DIRS for part in relative.parts):
            continue
        if path.name in EXCLUDED_FILES:
            continue
        result.append((relative.as_posix(), path.read_bytes()))
    return result


def main():
    token = os.environ.get("GITHUB_TOKEN", "").strip()
    if not token:
        token = getpass.getpass(
            "GitHub Personal Access Token（只勾 repo 权限，输入不显示）: "
        ).strip()
    if not token:
        print("没有拿到 Token，退出。")
        return 1

    print("正在确认账号 ...")
    user = call("GET", "/user", token)
    owner = user["login"]
    print(f"账号：{owner}")

    default_name = PROJECT_DIR.name
    answer = input(f"仓库名（回车用 {default_name}）: ").strip()
    repo_name = answer or default_name

    base = f"/repos/{owner}/{repo_name}"
    print(f"正在检查仓库 {owner}/{repo_name} ...")
    try:
        call("GET", base, token)
        print("仓库已存在，会在它上面新增一个提交。")
    except ApiError as error:
        if error.code != 404:
            raise
        print("仓库不存在，正在创建 ...")
        call(
            "POST",
            "/user/repos",
            token,
            {
                "name": repo_name,
                "description": "偏振之门：用 AI Agent 做的第一个偏振片小游戏",
                "private": False,
                "auto_init": False,
            },
        )
        print("仓库已创建。")

    base_tree = None
    parent_sha = None
    try:
        ref = call("GET", f"{base}/git/ref/heads/main", token)
        parent_sha = ref["object"]["sha"]
        commit = call("GET", f"{base}/git/commits/{parent_sha}", token)
        base_tree = commit["tree"]["sha"]
    except ApiError as error:
        if error.code != 404:
            raise

    files = collect_files()
    print(f"正在上传 {len(files)} 个文件 ...")
    tree_entries = []
    for index, (relative, content) in enumerate(files, 1):
        blob = call(
            "POST",
            f"{base}/git/blobs",
            token,
            {
                "content": base64.b64encode(content).decode("ascii"),
                "encoding": "base64",
            },
        )
        tree_entries.append(
            {"path": relative, "mode": "100644", "type": "blob", "sha": blob["sha"]}
        )
        print(f"  [{index}/{len(files)}] {relative}")

    tree_payload = {"tree": tree_entries}
    if base_tree:
        tree_payload["base_tree"] = base_tree
    tree = call("POST", f"{base}/git/trees", token, tree_payload)

    commit_payload = {"message": COMMIT_MESSAGE, "tree": tree["sha"]}
    if parent_sha:
        commit_payload["parents"] = [parent_sha]
    new_commit = call("POST", f"{base}/git/commits", token, commit_payload)

    ref_path = f"{base}/git/refs"
    ref_payload = {"ref": "refs/heads/main", "sha": new_commit["sha"]}
    if parent_sha:
        call("PATCH", f"{ref_path}/heads/main", token, {"sha": new_commit["sha"]})
    else:
        call("POST", ref_path, token, ref_payload)

    print("")
    print(f"提交完成：{new_commit['sha'][:7]}")
    print(f"仓库地址：https://github.com/{owner}/{repo_name}")
    print("两份 Markdown 已在仓库根目录。")

    try:
        call(
            "POST",
            f"{base}/pages",
            token,
            {"source": {"branch": "main", "path": "/"}},
        )
        print(f"Pages 已开启：https://{owner}.github.io/{repo_name}/")
        print("注意：Day 2 加上 index.html 之后这个地址才有内容。")
    except ApiError as error:
        print(f"Pages 自动开启没成功（{error.code}），后面到 Settings → Pages 手动开一下。")
        print(f"详情：{str(error).splitlines()[-1][:200]}")

    print("")
    print("Token 没有保存到本地。建议现在去 GitHub 设置里撤销这个 Token。")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except ApiError as error:
        print(f"\n出错了：{error}", file=sys.stderr)
        sys.exit(1)
    except KeyboardInterrupt:
        print("\n已取消。", file=sys.stderr)
        sys.exit(130)
