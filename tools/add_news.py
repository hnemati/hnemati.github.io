#!/usr/bin/env python3
"""Add a news post to microblog/posts.json.

Usage (from the repository root):

    python3 tools/add_news.py "Text of the post ..." \
        [--image URL] [--linkedin URL] [--title "Short headline"] \
        [--kind hiring|research|award|talk|update] \
        [--date 2026-07-30T09:00:00Z]

With no arguments it runs interactively and prompts for each field.
The post is prepended to posts.json; commit and push to publish.

tools/editor.html does the same thing with a live preview if you prefer a form.

Suggested workflow for keeping the site and LinkedIn in sync:
  1. Write the announcement here first (it becomes the canonical text).
  2. Paste the same text into a LinkedIn post.
  3. On LinkedIn: open the published post's "..." menu -> "Copy link to post",
     then add it with --linkedin (or edit the post's "linkedin" field) so the
     site links back to the LinkedIn discussion.
"""

import argparse
import datetime
import json
import sys
from pathlib import Path

POSTS = Path(__file__).resolve().parent.parent / "microblog" / "posts.json"


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("text", nargs="?", help="post text (prompted for if omitted)")
    ap.add_argument("--image", default="", help="image URL (optional)")
    ap.add_argument("--linkedin", default="", help="URL of the matching LinkedIn post (optional)")
    ap.add_argument("--title", default="", help="short headline (optional)")
    ap.add_argument("--kind", default="",
                    choices=["", "hiring", "research", "award", "talk", "update"],
                    help="category chip; guessed from the text if omitted")
    ap.add_argument("--date", default="", help="ISO timestamp, defaults to now (UTC)")
    args = ap.parse_args()

    text = args.text
    image, linkedin, title = args.image, args.linkedin, args.title
    if text is None:
        print("Post text (finish with an empty line):")
        lines = []
        while True:
            line = sys.stdin.readline()
            if not line or line.strip() == "":
                break
            lines.append(line.rstrip("\n"))
        text = "\n".join(lines).strip()
        if not text:
            sys.exit("No text given — aborting.")
        image = input("Image URL (optional): ").strip()
        linkedin = input("LinkedIn post URL (optional): ").strip()
        title = input("Short headline (optional): ").strip()

    timestamp = args.date or datetime.datetime.now(datetime.timezone.utc) \
        .strftime("%Y-%m-%dT%H:%M:%SZ")

    posts = json.loads(POSTS.read_text(encoding="utf-8"))
    post = {"text": text, "image": image, "timestamp": timestamp, "linkedin": linkedin}
    if title:
        post["title"] = title
    if args.kind:
        post["kind"] = args.kind
    posts.insert(0, post)
    POSTS.write_text(json.dumps(posts, indent=4, ensure_ascii=False) + "\n",
                     encoding="utf-8")
    print(f"Added post dated {timestamp} to {POSTS}")
    print("Review with a local server (python3 -m http.server), then commit and push.")


if __name__ == "__main__":
    main()
