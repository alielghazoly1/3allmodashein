import { useDispatch, useSelector } from 'react-redux';
import { ADDRESS_FIELDS, ADDRESS_LIMITS } from '@3allmoda/shared';
import { Field, Input, TextArea } from '@3allmoda/ui';
import { changeAddress } from '../draft/orderDraftThunks';
import { GovernorateCombobox } from './GovernorateCombobox';

/**
 * The three parts of a shipping address — the governorate (typed, picked from the suggestions), the markaz or city,
 * and the rest in detail. All required. Used by the new order (its draft) and when the customer changes the address.
 *   address / errors — { governorate, area, details } · onFieldChange(field, value)
 *   idPrefix — keeps the ids unique when two forms are on the page
 */
export function AddressInputs({ address, errors = {}, onFieldChange, disabled = false, firstFieldRef, idPrefix = 'address' }) {
  const set = (field) => (event) => onFieldChange(field, event.target.value);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={ADDRESS_FIELDS.governorate} htmlFor={`${idPrefix}-governorate`} error={errors.governorate}>
        <GovernorateCombobox
          id={`${idPrefix}-governorate`}
          inputRef={firstFieldRef}
          value={address.governorate}
          onChange={(value) => onFieldChange('governorate', value)}
          invalid={Boolean(errors.governorate)}
          disabled={disabled}
        />
      </Field>

      <Field label={ADDRESS_FIELDS.area} htmlFor={`${idPrefix}-area`} error={errors.area}>
        <Input
          id={`${idPrefix}-area`}
          value={address.area}
          onChange={set('area')}
          disabled={disabled}
          maxLength={ADDRESS_LIMITS.areaMax}
          autoComplete="address-level2"
          placeholder="مثلاً: مركز طنطا، مدينة نصر"
          invalid={Boolean(errors.area)}
        />
      </Field>

      <Field label={ADDRESS_FIELDS.details} htmlFor={`${idPrefix}-details`} error={errors.details} className="sm:col-span-2">
        <TextArea
          id={`${idPrefix}-details`}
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

/** Step 3 of a new order: the address of its draft (kept in the store and on the device). */
export function AddressFields({ disabled = false, firstFieldRef }) {
  const dispatch = useDispatch();
  const address = useSelector((state) => state.orderDraft.address);
  const errors = useSelector((state) => state.orderDraft.errors.address);
  return (
    <AddressInputs
      address={address}
      errors={errors}
      onFieldChange={(field, value) => dispatch(changeAddress(field, value))}
      disabled={disabled}
      firstFieldRef={firstFieldRef}
    />
  );
}
