import { TextField, Typography } from '@mui/material';
import { useId } from 'react';
import { FormFields, SectionGrid } from './composition';

type LocalDateTimeFieldProps = {
    label: string;
    value: string;
    onChange: (value: string) => void;
    error?: boolean;
    helperText?: string;
};

/** Keep the native date and time pickers readable as text grows. The form keeps one local ISO value. */
export function LocalDateTimeField({ label, value, onChange, error, helperText }: LocalDateTimeFieldProps) {
    const labelId = useId();
    const helperId = useId();
    const [date = '', time = ''] = value.split('T');
    const inputSlots = {
        inputLabel: { shrink: true },
        htmlInput: { 'aria-describedby': helperText ? helperId : undefined },
    };

    const update = (nextDate: string, nextTime: string) => {
        onChange(nextDate || nextTime ? `${nextDate}T${nextTime}` : '');
    };

    return <FormFields role="group" aria-labelledby={labelId}>
        <Typography id={labelId} variant="caption" color="text.secondary">{label}</Typography>
        <SectionGrid rhythm="content" columns="repeat(auto-fit, minmax(min(100%, 14em), 1fr))">
            <TextField size="small" fullWidth type="date" label="Ngày"
                value={date} onChange={event => update(event.target.value, time)} error={error} slotProps={inputSlots} />
            <TextField size="small" fullWidth type="time" label="Giờ"
                value={time} onChange={event => update(date, event.target.value)} error={error} slotProps={inputSlots} />
        </SectionGrid>
        {helperText && <Typography id={helperId} variant="caption" color={error ? 'error.main' : 'text.secondary'}>
            {helperText}
        </Typography>}
    </FormFields>;
}
