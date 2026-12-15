const ORDER = { arrivals: 0, event: 1, note: 2 };
export function buildTimeline(world, size = 25) {
    const rows = [];
    for (const event of world.events)
        if (event.chapter !== undefined)
            rows.push({ kind: 'event', chapter: event.chapter, event });
    // First appearances: people, gods, places and groups (terms would drown the rest), gathered per chapter.
    const arrivals = new Map();
    for (const e of world.entries) {
        if (e.kind === 'term' || e.firstChapter === undefined || e.firstChapter > world.line)
            continue;
        arrivals.set(e.firstChapter, [...(arrivals.get(e.firstChapter) ?? []), e]);
    }
    for (const [chapter, entries] of arrivals) {
        entries.sort((a, b) => Number(b.role === 'main') - Number(a.role === 'main') || a.english.localeCompare(b.english));
        rows.push({ kind: 'arrivals', chapter, entries });
    }
    for (const note of world.notes)
        rows.push({ kind: 'note', chapter: note.chapter, note });
    rows.sort((a, b) => a.chapter - b.chapter || ORDER[a.kind] - ORDER[b.kind]);
    // Sections: by arc when events name arcs (a row belongs to the arc of the latest event at or before it),
    // otherwise by runs of chapters.
    const arcs = world.events.filter((e) => e.arc && e.chapter !== undefined).sort((a, b) => a.chapter - b.chapter);
    const sections = [];
    const push = (title, row) => {
        const last = sections[sections.length - 1];
        if (last && last.title === title) {
            last.rows.push(row);
            last.to = row.chapter;
        }
        else
            sections.push({ title, from: row.chapter, to: row.chapter, rows: [row] });
    };
    if (arcs.length) {
        let i = -1;
        for (const row of rows) {
            while (i + 1 < arcs.length && arcs[i + 1].chapter <= row.chapter)
                i++;
            push(i >= 0 ? arcs[i].arc : 'The beginning', row);
        }
    }
    else {
        for (const row of rows) {
            const start = Math.floor((row.chapter - 1) / size) * size + 1;
            push(`Chapters ${start}–${start + size - 1}`, row);
        }
    }
    return sections;
}
