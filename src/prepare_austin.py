import sys; sys.path.insert(0,'src')
from lw_data import *
ep=check(austin_from_raw(pd.read_csv('data/raw/austin_intakes.csv',low_memory=False),pd.read_csv('data/raw/austin_outcomes.csv',low_memory=False)),AUSTIN)
ep.to_csv('data/austin_episodes.csv.gz',index=False)
print(len(ep),os.path.getsize('data/austin_episodes.csv.gz')/1e6); print(ep.exit.value_counts(normalize=True).round(3))
l=ep[ep.days>3];print(len(l));print(l.exit.value_counts(normalize=True).round(3).head(8));print(l.days.describe(percentiles=[.25,.5,.75,.9,.95]))
for f in LEVELS: print(l[f].value_counts(normalize=True).round(3).to_dict())
print(l.groupby(l.start.dt.year).days.agg(['size','median','mean']))
