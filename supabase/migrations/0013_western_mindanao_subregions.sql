-- Add the three Western Mindanao subdivisions while continuing to accept WM
-- for existing records that have not yet been assigned to a subdivision.
create or replace function public.region_codes() returns text[]
language sql immutable as $$
  select array[
    'NCR','CAR','I','II','III','IV-A','IV-B','V','VI','NIR','VII','VIII','IX','X','XI','XII','XIII','BARMM',
    'CV','IL','PNS','CL','MN','ME','MS','MR','CMT','LGN','BCL','PLW','ST','WV','CVY','EV','NM','CM','SM',
    'WM1','WM2','WM3','WM','INTL'
  ]
$$;
