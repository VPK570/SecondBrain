import { Field } from "@/components/retro";
import type { Subject } from "@/lib/queries";

interface SubjectFieldProps {
  subjects: Subject[];
  value: string;
  onChange: (id: string) => void;
  className?: string;
}

export function SubjectField({ subjects, value, onChange, className }: SubjectFieldProps) {
  return (
    <Field as="select" label="Subject" className={className} value={value} onChange={(event) => onChange(event.target.value)}>
      {subjects.map((subject) => (
        <option key={subject.id} value={subject.id}>
          {subject.name}
        </option>
      ))}
    </Field>
  );
}
