export function fetchedStatus(records) {
  return records.length === 0 ? 'empty' : 'ok';
}

export function journalStatus(journals) {
  const statuses = Object.values(journals).map((journal) => journal.status);
  if (!statuses.some((status) => status === 'ok')) return 'error';
  return statuses.every((status) => status === 'ok') ? 'ok' : 'partial';
}
