# Halo design system
Tokens live in `:root` at the top of style.css. Use them; do not hardcode values.

| Token | Use |
|---|---|
| `--spring` | Movement of cards, panel, buttons. Settles with a small overshoot, so it can be interrupted from its current position |
| `--fast` `--med` `--slow` | 0.12s press feedback, 0.4s fades and hover, 0.7s spatial moves |
| `--glass` `--edge` | Frosted surface fill and its 1px rim |
| `--dim` | Secondary text |
| `--hit` | Minimum control size, 44px |
| `--r-card` `--r-pill` | Corner radii |

Motion rules: respond on press, never lock input during a move, drag follows the pointer 1:1, and `prefers-reduced-motion` turns all motion off.
Components: glass surface (card, bar, panel), icon button (hover, pressed, focus-visible), tab, song row, toast.
