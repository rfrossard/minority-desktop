# Minority Desktop

A wall of videos, slide decks, news and 3D objects that you control with your bare hands and your voice, through an ordinary webcam and microphone. Inspired by the interface in *Minority Report*.

[Português](README.pt-BR.md)

![The 3D objects page: electric car, humanoid robot, robotic hand, quantum computer, brain, neural network, AI chip and more](docs/3d-objects.jpg)

## What it does

- **Hand control.** Pinch to open, drag to turn the page, use two hands to zoom and rotate, turn a closed fist to close. Every session starts with a short calibration of your hands.
- **Eye control.** With a video or a presentation open, wink to pause, or hold one eye closed to move forward or back.
- **Voice commands (optional).** Say "open this", "next slide" or "skip 30 seconds", in English or Portuguese. Speech is recognized on your computer.
- **Your files.** Drop MP4, MOV, WebM, PDF, PowerPoint or HTML files into `~/Minority Desktop` and they appear on the wall.
- **Presentation mode.** Full screen, with slides turned by thumb, index finger, pinch or keyboard.
- **News.** Follow YouTube channels, sites and topics. Vote with your thumb and the app learns what to show first.
- **People.** Follow someone and see their latest YouTube videos, blog posts, Instagram posts and news that mentions them. X and LinkedIn open on their official pages.
- **3D objects.** Twelve models you can rotate, zoom and take apart, including a robotic hand that copies yours.
- **English and Portuguese**, switchable inside the app.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer and a webcam. The app is made for macOS 13 or newer.

```bash
git clone https://github.com/rfrossard/minority-desktop.git
cd minority-desktop
npm install
npm start
```

Allow camera access when macOS asks. If nothing shows up, check System Settings, Privacy & Security, Camera. Choose **English** on the opening screen.

The repository ships without videos or presentations, so those two pages start empty. Add your own files to `~/Minority Desktop`.

**No camera?** Try it with simulated hands:

```bash
npm run build && npx electron . --demo
```

**On-device translation (optional).** This downloads the Firefox Translations models, used to translate headlines and summaries on your computer. It needs Python 3.

```bash
bash scripts/baixar-traducao.sh
```

**Better summaries (optional).** With [Ollama](https://ollama.com) running and a local model installed, article summaries are written by that model. Without it, the app picks sentences from the article itself.

## Main gestures

| Gesture | Action |
| --- | --- |
| Open palm, held still | Turn control on |
| Short pinch | Open an item, press a button, pause a video |
| Pinch and move sideways | Next or previous page of the wall |
| Pinch held still for 0.6 s, then move | Pick up and move an item |
| Two pinches: apart, together or turning | Zoom and rotate |
| Closed fist, turned like a key | Close the open item, or arrange the wall in rows |
| Closed fist, held still | Freeze the screen |
| Lower your hand | Rest |

The app draws each gesture on screen and suggests what you can do next. The [Portuguese README](README.pt-BR.md) has the complete list, including eyes, video and news controls.

## Voice commands

Voice is off by default. In **Settings**, **Voice**, download the speech model once (672 MB, from Hugging Face) and turn it on there or with the **Z** key.

| Topic | Examples |
| --- | --- |
| Open and close | "open this" while pointing, "open the brain", "show the news", "go back" |
| Video | "pause the video", "skip 30 seconds", "louder", "full screen" |
| Slides | "present this", "next slide", "slide 7" |
| News | "show the summary", "next story", "share on WhatsApp" (you always press send) |
| Search | "search for AI agents" |

While you present, or while a video plays with sound, start with "computer".

## Website

The same app also runs as a website, with each visitor's own webcam. Camera images never leave the visitor's computer. People create an account to keep their own files, and an administrator approves accounts and sets how much space each one gets.

- `npm run dev:web` builds and serves it on your machine. `npm run build:web` only builds it.
- To host it on Vercel, deploy this branch, connect a **private** Blob store and set `ADMIN_CODIGO_SHA256` to the SHA-256 (hex) of a secret code. Open `https://your-site/#admin=<code>` once to create the administrator account.
- The website leaves out voice commands, local models and PowerPoint files (export them to PDF).

## Privacy

Camera images are processed on your computer. They are not recorded or sent anywhere. The microphone is used only while voice is on, and audio is also processed on your computer and never recorded. It uses the internet for the sources and searches you choose and for the pages you open.

## Development

```bash
npm test
```

| Folder | Contents |
| --- | --- |
| `src/` | Interface, gesture engine (`engine.js`), eye reading (`eyes.js`), 3D objects |
| `electron/` | App window, files, news sources, summaries |
| `test/` | Automated tests |
| `scripts/` | Asset preparation and Mac packaging |

Built with Electron, three.js, MediaPipe, PDF.js and sherpa-onnx. Code comments are in Portuguese.

## License and credits

The project's own code is released under the [MIT License](LICENSE). Third-party code, models, map data and 3D assets keep their own licenses, listed in [NOTICE.md](NOTICE.md). This is an independent project, not affiliated with or endorsed by the makers of the film.
