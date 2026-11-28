const jakartaDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function getJakartaDate(date = new Date()) {
  if (!Number.isFinite(date.getTime())) {
    throw new RangeError('Tanggal tidak valid')
  }

  const parts = jakartaDateFormatter.formatToParts(date)
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))

  return `${(values.year ?? '').padStart(4, '0')}-${values.month}-${values.day}`
}
