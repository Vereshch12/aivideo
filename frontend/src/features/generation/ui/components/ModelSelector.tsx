import { Dropdown, DropdownOption } from '@/shared/ui/dropdown';

interface ModelSelectorProps {
  options: DropdownOption[];
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
}

export function ModelSelector({ options, value, onChange, label, placeholder }: ModelSelectorProps) {
  return (
    <div className="space-y-3">
      <Dropdown
        options={options}
        value={value}
        onChange={onChange}
        label={label}
        placeholder={placeholder}
      />
    </div>
  );
}

