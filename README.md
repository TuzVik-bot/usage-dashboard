# usage-dashboard

A Claude Code mod that shows how a session spends tokens, in a pane beside the
chat and a one-line band above the prompt.

Мод для Claude Code: панель рядом с чатом и строка над полем ввода, где видно
контекстное окно, лимиты подписки, скорость ответа и расход токенов по проекту.

## What it shows

The pane is titled **Квота и расход** and has two tabs.

**Обзор (overview)**

- **Subscription limits**: a table with the five-hour and weekly windows in
  percent, colored green, orange or red as they fill, with the time until each
  resets. They appear after the first model response.
- **Context window**: tokens used out of the window, as a meter, plus the
  largest categories the way `/context` breaks them down.
- **Current chat**: tiles for the model, average speed, cache hit rate and
  time to first token over the last ten requests, with the session's cost
  estimate under them.
- **Project**: totals per working folder across sessions, switchable between
  today and the last seven days: requests with their success rate, total
  tokens, cost estimate and average time to first token, with the date range
  and the number of sessions.

**Запросы (requests)**: the last 30 model requests with time, model, input,
output, tokens per second and time to first token. Failed requests are red,
subagent requests are marked with `↳`.

Speed is output tokens per second counted from the first token, so the wait
for the first token does not lower it. Costs are estimates at API prices; on a
subscription they are a reference figure, not a charge. Project totals are kept
in the mod's own store on your machine.

The band above the prompt reads like
`● 5 ч 66% · Неделя 73% · ↗ 61 tok/s · Кэш 92% · Контекст 42%`, with buttons
to open the pane or hide the band. The `/usage-stats` command opens the pane
and prints the same line.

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
