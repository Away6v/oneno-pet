export function syncRange(input: HTMLInputElement, value?: string | number): void {
  if (value !== undefined) input.value = String(value);
  const min = Number(input.min || 0);
  const max = Number(input.max || 100);
  const percent = max > min ? (input.valueAsNumber - min) / (max - min) * 100 : 0;
  input.style.setProperty("--range-progress", `${percent}%`);
}
