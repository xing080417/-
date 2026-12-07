# -*- coding: utf-8 -*-
"""把 ad-platform 打包成单文件版：CSS 与所有 JS 内联，file:// 双击即可运行。

用法：python tools/build_single.py
"""
import os
import re

W = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(W)

CSS = ["app.css", "theme.css"]
FILES = ["content.js", "config.js", "util.js", "data.js", "api.js", "schedule.js", "map.js",
         "calendar.js", "monitor.js", "plan.js", "i18n.js", "custom.js", "app.js"]


def main():
    html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    js = "\n".join(open(os.path.join(ROOT, "assets/js", f), encoding="utf-8").read() for f in FILES)

    # 样式：按与原页面相同的顺序内联
    for name in CSS:
        css = open(os.path.join(ROOT, "assets/css", name), encoding="utf-8").read()
        tag = '<link rel="stylesheet" href="assets/css/%s" />' % name
        html = html.replace(tag, "<style>\n/* ==== %s ==== */\n" % name + css + "\n</style>")

    html = re.sub(r'\s*<script src="assets/js/[^"]+"></script>', "", html)
    html = html.replace("</body>", "<script>\n" + js + "\n</script>\n</body>")

    out = os.path.join(ROOT, "单文件版.html")
    open(out, "w", encoding="utf-8").write(html)
    print("rebuilt", len(html.encode("utf-8")), "bytes ->", out)


if __name__ == "__main__":
    main()