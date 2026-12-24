// Talks to Firebase. The biodata is kept in one record: biodata/main.
const connected = () => Boolean(backend.apiKey && backend.projectId);

const recordUrl = () =>
  `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(backend.projectId)}` +
  "/databases/(default)/documents/biodata/main";

// Returns { details, version }, or null if nothing has been saved yet.
async function readSaved() {
  const response = await fetch(`${recordUrl()}?key=${encodeURIComponent(backend.apiKey)}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Could not read the biodata (error ${response.status}).`);
  const record = await response.json();
  return { details: JSON.parse(record.fields.json.stringValue), version: record.updateTime };
}
