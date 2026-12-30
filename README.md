# Karada Pose

Pose a 3D figure in the browser, then save a picture, a stick figure or the pose itself.
**Free for any use, also commercial. No credit needed.** ([日本語](README.ja.md))

Made by [@hanageruge](https://x.com/hanageruge), who also makes [JINTAI 3D](https://jintai3d.com/en/), human anatomy in 3D in your browser.

![The pose shelf and the figure](docs/screen.png)

## Try it

You need [Node.js](https://nodejs.org) 22.15 or newer. Nothing has to be installed or built.

```
npm start
```

Then open http://localhost:8080. Any web server that shows this folder works too, for example GitHub Pages.

## What is in here

- **1,824 poses** with English and Japanese names: daily life, sports, dance, gestures, exercise
- **Two bodies**, a woman and a man, each with a skeleton
- **A motion model**: joints with a normal range, a shoulder blade and a spine that move along, feet that stay on the floor, bones and limbs that do not enter each other
- **A small screen** for desktop and phone, in English and Japanese

Build your own screen if you like. The model does not need ours.

## Use the model in your own page

```js
import { Figure } from './model/figure.js'        // needs three.js under the name "three", see index.html

const read = name => fetch('data/' + name).then(r => r.json())
const figure = await Figure.load('woman', read)   // or 'man'
scene.add(figure.mesh)

const { poses } = await read('poses.json')
figure.setPose(poses.find(p => p.en.startsWith('Baseball')))
figure.controls('elbowL')[0].set(90)              // degrees
figure.drag('handR', new Vector3(-.3, 1.4, .3))   // metres; +Y up, +Z in front, +X on the person's left
figure.update()                                   // before drawing
```

**[How the movement works](docs/how-it-works.md)** explains the order of the calculation, and which values are measured and which are estimated.

| Path | Content |
|---|---|
| `model/` | The motion model. `figure.js` is the way in |
| `data/poses.json` | The poses: names, category, joint rotations |
| `data/body-*.json`, `data/bones-*.json`, `data/rig.json` | Bodies, skeletons, joints |
| `data/sources.json` | Where every body, bone and pose comes from |
| `index.html`, `ui.js`, `words.js`, `style.css` | The small screen |
| `test/` | `npm test` |

A saved pose (`pose-frame/1`) holds one quaternion for each joint, relative to its parent. All of them at identity is a person standing with hanging arms.

## Good to know

- Poses and shapes are estimates for drawing and design. They are not medical measurements.
- Rackets, chairs, partners and other props are not drawn. The shelf says so where one belongs to the pose.
- The shoulder is still being worked on. Skin can look creased with the arms fully raised or pulled across the chest.
- Thumbs stand out a little in closed fists.

## Licence

Everything made for this project is released under [CC0 1.0](LICENSE). The bodies come from MakeHuman, the skeleton from Blender Studio, and some poses from CC0 collections; all of them are CC0 as well. The list is in `data/sources.json`.
The one exception is [three.js](https://threejs.org) in `vendor/`, under the MIT licence. Keep `vendor/three-LICENSE.txt` when you pass the code on. Pictures you make are not affected.

## About the maker

I make tools that show how the body moves.

- **[JINTAI 3D](https://jintai3d.com/)**: peel off the muscles, look at the bones and nerves behind them, and see how they work. Free, in the browser, no sign-up.
- **Me on X**: [@hanageruge](https://x.com/hanageruge) (development notes, in Japanese)
- **JINTAI 3D**: [X](https://x.com/jintai3d) · [Instagram](https://www.instagram.com/jintai3d/) · [YouTube](https://www.youtube.com/@jintai3d) · [TikTok](https://www.tiktok.com/@jintai3d) · [Threads](https://www.threads.com/@jintai3d)

You never have to credit Karada Pose. If you make something with it, I would love to see it: post it with **#KaradaPose**. A star on this repository helps others find it.
