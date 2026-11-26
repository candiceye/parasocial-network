export function SectionTabs<T extends string>({ sections, selected, onSelect, label }: {
  sections: readonly T[]; selected: T; onSelect: (section: T) => void; label: string;
}) {
  return <div className="tabs section-tabs" role="group" aria-label={label}>
    {sections.map(section => <button key={section} type="button" aria-pressed={section === selected}
      className={section === selected ? "on" : ""} onClick={() => onSelect(section)}>{section}</button>)}
  </div>;
}
