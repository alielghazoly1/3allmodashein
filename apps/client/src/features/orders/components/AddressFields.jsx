import { ChevronDown } from 'lucide-react';
import { useDispatch, useSelector } from 'react-redux';
import { ADDRESS_FIELDS, ADDRESS_LIMITS, EG_GOVERNORATES } from '@3allmoda/shared';
import { Field, Input, TextArea, cn, inputClass } from '@3allmoda/ui';
import { changeAddress } from '../draft/orderDraftThunks';

/**
 * Step 3 — where to ship the order: the governorate (from the list), the markaz or city, and the rest in detail.
 * All three are required. The next order starts with the same address (it can be changed).
 *   firstFieldRef — the page focuses the first missing field when sending stops on it
 */
export function AddressFields({ disabled = false, firstFieldRef }) {
  const dispatch = useDispatch();
  const address = useSelector((state) => state.orderDraft.address);
  const errors = useSelector((state) => state.orderDraft.errors.address) ?? {};
  const set = (field) => (event) => dispatch(changeAddress(field, event.target.value));

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={ADDRESS_FIELDS.governorate} htmlFor="address-governorate" error={errors.governorate}>
        <div className="relative">
          <select
            id="address-governorate"
            ref={firstFieldRef}
            value={address.governorate}
            onChange={set('governorate')}
            disabled={disabled}
            autoComplete="address-level1"
            aria-invalid={Boolean(errors.governorate) || undefined}
            className={cn(inputClass(Boolean(errors.governorate)), 'appearance-none pe-10', !address.governorate && 'text-ink-muted/80')}
          >
            <option value="" disabled>
              اختار المحافظة
            </option>
            {EG_GOVERNORATES.map((governorate) => (
              <option key={governorate} value={governorate}>
                {governorate}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute end-3.5 top-1/2 size-[18px] -translate-y-1/2 text-ink-muted" aria-hidden />
        </div>
      </Field>

      <Field label={ADDRESS_FIELDS.area} htmlFor="address-area" error={errors.area}>
        <Input
          id="address-area"
          value={address.area}
          onChange={set('area')}
          disabled={disabled}
          maxLength={ADDRESS_LIMITS.areaMax}
          autoComplete="address-level2"
          placeholder="مثلاً: مركز طنطا، مدينة نصر"
          invalid={Boolean(errors.area)}
        />
      </Field>

      <Field label={ADDRESS_FIELDS.details} htmlFor="address-details" error={errors.details} className="sm:col-span-2">
        <TextArea
          id="address-details"
          rows={2}
          value={address.details}
          onChange={set('details')}
          disabled={disabled}
          maxLength={ADDRESS_LIMITS.detailsMax}
          autoComplete="street-address"
          placeholder="الشارع، رقم العمارة أو البيت، الدور والشقة، وأي علامة مميزة جنبك"
          invalid={Boolean(errors.details)}
          className="min-h-20"
        />
      </Field>
    </div>
  );
}
