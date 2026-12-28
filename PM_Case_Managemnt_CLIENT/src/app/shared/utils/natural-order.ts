// Orders names the way people read lists: "Woreda 2" before "Woreda 10", case ignored.
export const naturalOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
