---
'@stati/core': patch
---

Parse custom RSS `pubDate` mappings with the same date rules as front matter. Times without a time zone now use UTC. Non-ISO strings are no longer accepted. Invalid values trigger a warning and leave the item in the feed without a publication date.
