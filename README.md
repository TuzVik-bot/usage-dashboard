# usage-dashboard

A Claude Code mod that shows how a session spends tokens, in a pane beside the
chat and a one-line band above the prompt.

Мод для Claude Code: панель рядом с чатом и строка над полем ввода, где видно
контекстное окно, лимиты подписки, скорость ответа и расход токенов по проекту.

## What it shows

- **Context window**: tokens used out of the window, as a meter, plus the
  largest categories (messages, system prompt, tools, free space) the way
  `/context` breaks them down.
- **Subscription limits**: the five-hour and seven-day windows in percent, with
  the time until each resets. They appear after the first model response.
- **Speed**: output tokens per second for the last model step, the average over
  the last ten steps, and a sparkline. The figure is approximate: a step's time
  includes the wait for its first token.
- **This session**: input tokens (cache read, cache write, new), output tokens,
  model steps, and the cost at API prices. On a subscription that cost is a
  reference figure, not a charge.
- **Project**: totals per working folder across sessions, with one row per day
  for the last week. They are kept in the mod's own store on your machine.

The band above the prompt reads like `Контекст 42% · 5ч 18% · 7д 9% · 61 ток/с`,
with buttons to open the pane or hide the band. The `/usage-stats` command opens
the pane and prints the same line.

## Install

At the prompt of a terminal session:

```
/plugin install usage-dashboard --marketplace TuzVik-bot/usage-dashboard
```

Answer `y` to add the marketplace, then pick a scope (user scope loads it in
every session).

From a shell:

```bash
claude plugin install usage-dashboard --marketplace TuzVik-bot/usage-dashboard
```

In the desktop app, where `/plugin` does not run: click + next to the prompt
box, then Plugins, Add marketplace with `TuzVik-bot/usage-dashboard`, then Add
plugin.

## Develop

```bash
claude plugin validate .
claude plugin test .
```

## License

MIT
