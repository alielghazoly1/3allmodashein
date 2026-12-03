import { cn, inputClass } from '@3allmoda/ui';
import { useGetTeamQuery } from '../teamApi';

/**
 * Pick a team member (filters by "who did it"). Only for admins who can see the team (the owner).
 *   <MemberSelect value={id} onChange={setId} allLabel="كل الفريق" prefix="اشتغل عليه: " />
 */
export function MemberSelect({ value, onChange, allLabel = 'كل أعضاء الفريق', prefix = '', label = 'عضو الفريق', className }) {
  const { data: team } = useGetTeamQuery();
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)} className={cn(inputClass(false), 'pe-3', className)} aria-label={label}>
      <option value="">{allLabel}</option>
      {team?.map((member) => (
        <option key={member.id} value={member.id}>
          {prefix}
          {member.name}
          {member.isActive ? '' : ' (موقوف)'}
        </option>
      ))}
    </select>
  );
}
