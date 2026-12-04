<!--
  @component
  The Calendar tab (PLAN 4.8): a full year with ISO week numbers, laid out like Felipe's reference
  (`docs/reference/whatweekisit.jpg`). Top to bottom: a line naming the current week and year, the
  year switcher, twelve month tables, and the year's facts. The current week's row is gold, in every
  month it touches. Display only: no events, no notes.

  Loaded on demand by `ui/EditorPane.svelte` (PLAN 8: not in the first screen's code). The shown
  year lives in the session, which sets it to the current year whenever the calendar is opened;
  today's date comes from the session's clock, so the highlight moves at midnight.

  Talks to: `app/session.svelte.ts`, `calendar/weeks.ts`, `config.ts`, `strings.ts`.
-->
<script lang="ts">
  import type { Session } from '../app/session.svelte.ts';
  import { CALENDAR_YEARS } from '../config.ts';
  import { calendar as t } from '../strings.ts';
  import { isoWeek, monthRows, yearFacts } from './weeks.ts';

  interface Props {
    /** The running session. */
    session: Session;
  }
  let { session }: Props = $props();

  const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const pad = (n: number): string => String(n).padStart(2, '0');

  let today = $derived(session.today.current);
  let now = $derived(isoWeek(today.year, today.month, today.day));
  let year = $derived(session.calendarYear);
  let months = $derived(MONTHS.map((month) => ({ month, rows: monthRows(year, month) })));
  let facts = $derived(yearFacts(year));
  let weekday = (n: number): string => t.weekdays[n - 1] ?? '';
</script>

<div class="calendar" role="region" aria-label={t.label} data-testid="calendar-view">
  <div class="page">
    <p class="summary" data-testid="calendar-summary">
      {t.summaryBefore}<strong>{now.week}</strong>{t.summaryMiddle}<strong>
        {now.year}
      </strong>{t.summaryAfter}
    </p>

    <nav class="years" aria-label={t.years} data-testid="calendar-years">
      {#if year !== today.year}
        <button
          type="button"
          class="link today"
          title={t.todayTitle}
          onclick={() => session.showCalendarYear(today.year)}
          data-testid="calendar-today"
        >
          {t.today}
        </button>
      {/if}
      <button
        type="button"
        class="link"
        title={t.previousYear(year - 1)}
        disabled={year <= CALENDAR_YEARS[0]}
        onclick={() => session.showCalendarYear(year - 1)}
        data-testid="calendar-previous"
      >
        {year - 1}
      </button>
      <span class="bar" aria-hidden="true">|</span>
      <span class="shown" aria-current="page" data-testid="calendar-year">{year}</span>
      <span class="bar" aria-hidden="true">|</span>
      <button
        type="button"
        class="link"
        title={t.nextYear(year + 1)}
        disabled={year >= CALENDAR_YEARS[1]}
        onclick={() => session.showCalendarYear(year + 1)}
        data-testid="calendar-next"
      >
        {year + 1}
      </button>
    </nav>

    <div class="months">
      {#each months as { month, rows } (month)}
        <section class="month" data-testid="calendar-month" data-month={month}>
          <h3>{t.months[month - 1]} {year}</h3>
          <table>
            <thead>
              <tr>
                <th scope="col" class="wn" title={t.weekNumberTitle}>{t.weekNumber}</th>
                {#each t.weekdaysShort as day (day)}
                  <th scope="col">{day}</th>
                {/each}
              </tr>
            </thead>
            <tbody>
              {#each rows as row (row.week)}
                {@const current = row.year === now.year && row.week === now.week}
                <tr
                  class:current
                  title={current ? t.currentWeek : undefined}
                  data-week={row.week}
                  data-current={current ? '' : undefined}
                >
                  <th scope="row" class="wn">{pad(row.week)}</th>
                  {#each row.days as day (day.month * 100 + day.day)}
                    <td class:other={!day.inMonth}>{day.day}</td>
                  {/each}
                </tr>
              {/each}
            </tbody>
          </table>
        </section>
      {/each}
    </div>

    <p class="facts" data-testid="calendar-facts">
      {t.facts(
        year,
        facts.leap,
        facts.weeks,
        weekday(facts.firstWeekday),
        weekday(facts.lastWeekday),
      )}
    </p>
  </div>
</div>

<style>
  .calendar {
    height: 100%;
    overflow: auto;
    background: var(--paper);
    color: var(--text);
    font-family: var(--font-ui);
  }
  .page {
    --gap: 20px;
    max-width: 1180px;
    margin: 0 auto;
    padding: 20px 28px 32px;
  }
  .summary {
    margin: 0 0 4px;
    font-size: 15px;
  }
  .summary strong {
    color: var(--accent-text);
  }
  .years {
    display: flex;
    justify-content: flex-end;
    align-items: baseline;
    gap: 6px;
    margin-bottom: 16px;
    font-size: 15px;
  }
  .link {
    padding: 0;
    border: none;
    background: none;
    color: var(--text);
    font: inherit;
    text-decoration: underline;
    text-decoration-color: var(--accent);
    text-decoration-thickness: 2px;
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .link:disabled {
    color: var(--text-muted);
    text-decoration: none;
    cursor: default;
  }
  .today {
    margin-right: 10px;
  }
  .shown {
    color: var(--accent-text);
    font-weight: 700;
  }
  .bar {
    color: var(--text-muted);
  }
  /* Four blocks a row on a wide pane, then three, two or one; never narrower than 220 px. */
  .months {
    display: grid;
    grid-template-columns: repeat(
      auto-fill,
      minmax(max(220px, calc((100% - 3 * var(--gap)) / 4)), 1fr)
    );
    gap: 18px var(--gap);
  }
  /* Bold and upright (Felipe at the M9 gate: no italic). */
  h3 {
    margin: 0 0 6px;
    font-size: 18px;
    font-weight: 700;
    color: var(--heading);
    text-align: right;
  }
  /* Fixed layout: the seven day columns share the width equally, whatever their headers. */
  table {
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
    border: 1px solid var(--border);
    font-size: 14px;
    font-variant-numeric: tabular-nums;
    text-align: center;
  }
  thead tr {
    background: var(--dark);
    color: var(--on-dark);
  }
  thead th {
    padding: 3px 0;
    font-size: 11px;
    font-weight: 700;
  }
  thead th.wn {
    font-size: 12px;
  }
  td,
  tbody th {
    padding: 3px 0;
  }
  /* The month's own days a little heavier, for reading (M9 gate). */
  td {
    font-weight: 500;
  }
  /* Every other week on a light band, half panel and half paper, so a row is easy to follow. */
  tbody tr:nth-child(even) {
    background: color-mix(in srgb, var(--panel) 50%, var(--paper));
  }
  .wn {
    width: 14%;
  }
  tbody .wn {
    color: var(--text-muted);
    font-weight: 700;
  }
  /* The neighbouring months' days, fainter than muted (M9 gate; PLAN 4.9 deviation in DECISIONS). */
  td.other {
    color: var(--text-faint);
    font-weight: 400;
  }
  tbody tr.current {
    background: var(--accent);
  }
  tr.current td,
  tr.current .wn {
    color: var(--dark);
    font-weight: 700;
  }
  .facts {
    margin: 20px 0 0;
    font-size: 14px;
  }
</style>
