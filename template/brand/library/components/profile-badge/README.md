# Profile badge

Wherever the handle shows on screen (covers, end cards, any on-screen handle), show the brand's avatar with it as one badge, never the handle as bare text. A bare handle looks out of place; the avatar plus the handle reads like a profile chip people already know.

- `avatar-256.png`: put your own profile picture here (square, 256 px or larger, the same picture your account uses). It is not part of the kit. Image files in the library stay out of git.
- `badge.css`: the badge style. A dark frosted pill by default; add the class `pb--light` on light backgrounds. The colours can be changed with the variables at the top of the file (`--pb-bg`, `--pb-border`, `--pb-ink`).
- Fonts: the badge uses Inter, one of the kit's bundled fonts (`Inter-Bold.ttf`, in the engine's `fonts` folder), then a system font. To match the brand's own cover font, change the `font` line in `badge.css`.
- In a cover or HTML scene: copy `avatar-256.png` into the reel's `assets/profile.png`, include `badge.css`, and write your own handle in the markup:

  `<div class="pb"><img src="assets/profile.png" alt=""><span>@yourhandle</span></div>`

- Keep it inside the cover's safe core (x 35 to 1045, y 285 to 1635) and out of the video's bottom 300 px and right 120 px, where the app's buttons and caption sit.
- Add a row for the avatar to `../../INDEX.md` when you add it, with the rights column set to yes only if it is your own picture.
