#!/usr/bin/env python3
"""模块化等价性校验（已适配 refactor/modular 分支结构）。

对比「main 分支单文件版 index.html」的顶层定义集合与「当前分支 src/**/*.js + main.js」的顶层定义集合：
- 零遗漏：单文件版里的每个顶层 function/const/let/var 名字都能在模块里找到
- 零重复：同名顶层定义只允许出现一次（避免 script 顺序共享全局时互相覆盖）
新增的顶层名字（模块化加入的 Events / DebugPanel / v0.8 对象池工具函数等）不算错，列出即可。

用法:
  python3 tools/verify_split.py                 # 默认对比 git main:index.html
  python3 tools/verify_split.py --orig <file>   # 指定原始单文件
"""
import argparse
import pathlib
import re
import subprocess
import sys


def top_names(text):
    names = []
    for line in text.splitlines():
        m = re.match(r'^(?:function|const|let|var)\s+([A-Za-z_$][\w$]*)', line)
        if m:
            names.append(m.group(1))
    return names


def main():
    root = pathlib.Path(__file__).resolve().parent.parent
    ap = argparse.ArgumentParser()
    ap.add_argument('--orig', default=None, help='原始单文件 v0.7 HTML（默认 git main:index.html）')
    ap.add_argument('--allow-extra', default='', help='额外允许新增的顶层名字，逗号分隔')
    args = ap.parse_args()

    if args.orig:
        orig_text = pathlib.Path(args.orig).read_text(encoding='utf-8')
    else:
        try:
            orig_text = subprocess.run(
                ['git', '-C', str(root), 'show', 'main:index.html'],
                check=True, capture_output=True, text=True).stdout
        except Exception as e:
            print(f'读取 main:index.html 失败（{e}），请用 --orig 指定单文件版')
            sys.exit(2)

    orig = set(top_names(orig_text))
    files = sorted(root.glob('src/**/*.js')) + [root / 'main.js']
    seen = {}
    for f in files:
        for n in top_names(f.read_text(encoding='utf-8')):
            seen.setdefault(n, []).append(str(f.relative_to(root)))

    missing = sorted(orig - set(seen))
    dups = {k: v for k, v in seen.items() if len(v) > 1}
    allowed = {x.strip() for x in args.allow_extra.split(',') if x.strip()}
    extra = sorted(set(seen) - orig - allowed)

    print(f'单文件版顶层定义: {len(orig)} 个')
    print(f'模块化版顶层定义: {len(seen)} 个')
    print(f'零遗漏: {"✓" if not missing else missing}')
    print(f'零重复: {"✓" if not dups else dups}')
    print(f'模块化新增定义（允许）: {extra if extra else "无"}')
    ok = not missing and not dups
    print('结果: ' + ('✅ 等价性校验通过' if ok else '❌ 校验失败'))
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
