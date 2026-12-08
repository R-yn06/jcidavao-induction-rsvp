-- Keep legacy codes accepted for existing records, and add the region codes
-- currently used by the admin and RSVP forms.
create or replace function public.region_codes() returns text[]
language sql immutable as $$
  select array[
    'NCR','CAR','I','II','III','IV-A','IV-B','V','VI','NIR','VII','VIII','IX','X','XI','XII','XIII','BARMM',
    'CV','IL','PNS','CL','MN','ME','MS','MR','CMT','LGN','BCL','PLW','ST','WV','CVY','EV','NM','CM','SM','WM',
    'INTL'
  ]
$$;
