# Thumbnail rule for every family theater (Thomas, Dec 26 2026)

Every story picture in every theater (cards, Keep watching, up next, Timeline, Map, search,
the banner's still picture, coming soon) is a painting from that story, fully painted, in full color.
Never a person on camera, a title card, burned-in captions, or a frame where the painting is still appearing.

How to get one:
1. Best: the finished painting file (the story's "02 Paintings" folder in Drive, P01 or the best P file).
2. Otherwise a frame from the finished video, after the paint reveal has ended. Bunny's seek sheet
   https://vz-a2e3f84c-3f3.b-cdn.net/<video id>/seek/_0.jpg shows about one frame every 2 seconds;
   open .../play_720p.mp4?r=1#t=<seconds - 6> in the cloud browser at 960x640, screenshot, then
   python3 grab.py <screenshot> <out.jpg> (cuts the video out and drops the caption band).
3. If a story has no painting at all, say so; do not use anything else.

Check before building:
  python3 thumbs.py sheet <media-dir> /tmp/sheet.jpg     # look at every NEW or LOW COLOR picture
  python3 thumbs.py approve <media-dir> <file>...        # only after looking
Each build.mjs stops with "STOP: these stories need a finished, full-color painting first" if a
story's picture is missing or not approved (thumbs-ok.json in the media folder holds the approvals).
Hover previews (moving clips) are separate and were Thomas's own choice; leave them.
