import { MenuItem, TextField } from '@mui/material';
import { useId } from 'react';

export function CompactFilterSelect({ label, allValue = '', value = allValue, options, unavailableLabel = value, fullWidth, onChange }: {
    label: string;
    allValue?: '' | 'all';
    value?: string;
    options: readonly { value: string; label: string }[];
    unavailableLabel?: string;
    fullWidth?: boolean;
    onChange: (value: string) => void;
}) {
    const id = useId();
    const selected = options.find(option => option.value === value);
    return <TextField select id={id} size="small" value={value} fullWidth={fullWidth}
        data-ui-filter-item onChange={event => onChange(event.target.value)}
        slotProps={{ select: {
            displayEmpty: true,
            SelectDisplayProps: { 'aria-label': label, 'aria-labelledby': undefined },
            MenuProps: { slotProps: { list: { 'aria-label': label } } },
            renderValue: () => value === allValue ? label : `${label} · ${selected?.label || unavailableLabel}`,
        } }} sx={fullWidth ? { minWidth: 0 } : { maxWidth: 'min(15em, 100%)' }}>
        <MenuItem value={allValue}>Tất cả</MenuItem>
        {value !== allValue && !selected && <MenuItem value={value}>{unavailableLabel}</MenuItem>}
        {options.map(option => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
    </TextField>;
}
