#!/usr/bin/env python3
"""整合校验：原 index.html 与模块化版的顶层定义集合等价性对比。
零遗漏（原文件每个顶层定义都被搬走）且零重复（新项目中每个名字只定义一次）。"""
import re, sys, pathlib

ORIG = pathlib.Path('/workspace/Anomaly-Dungeon-2/index.html').read_text(encoding='utf-8')
NEW_DIR = pathlib.Path('/workspace/anomaly-dungeon-modular')

def top_names(text):
    """提取顶层（行首）function/const/let/var 定义名。"""
    names = set()
    for line in text.splitlines():
        m = re.match(r'^(?:function|const|let|var)\s+([A-Za-z_$][\w$]*)', line)
        if m:
            names.add(m.group(1))
    return names

orig_names = top_names(ORIG)
# 收集新项目所有 JS 文件（src/ + main.js，不含 events.js/debug.js 两个新增模块）
new_files = [p for p in NEW_DIR.rglob('*.js') if 'node_modules' not in str(p)]
added = {'events.js', 'debug.js'}  # 新增设施不参与等价对比

all_new = {}
dup = []
for f in sorted(new_files):
    for n in top_names(f.read_text(encoding='utf-8')):
        all_new.setdefault(n, []).append(f.relative_to(NEW_DIR))
new_names = set(all_new)

missing = orig_names - new_names       # 原有但新项目没搬走
extra   = new_names - orig_names       # 新项目多出来的（应为 events.js/debug.js 的 Events/DebugPanel）
dups    = {k: v for k, v in all_new.items() if len(v) > 1}

print(f"原文件顶层定义: {len(orig_names)} 个")
print(f"新项目顶层定义: {len(new_names)} 个")
print(f"零遗漏检查 - 未搬走的定义: {sorted(missing) if missing else '✓ 无遗漏'}")
print(f"零重复检查 - 重复定义: { {k: [str(x) for x in v] for k, v in dups.items()} if dups else '✓ 无重复'}")
print(f"新增定义（预期 Events/DebugPanel 相关）: {sorted(extra) if extra else '无'}")

ok = not missing and not dups
print("\n结果:", "✅ 等价性校验通过" if ok else "❌ 需要修复")
sys.exit(0 if ok else 1)
