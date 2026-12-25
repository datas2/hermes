import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './database';

export function useFinanceData() {
  const accounts = useLiveQuery(() => db.accounts.toArray(), [], []);
  const creditCards = useLiveQuery(() => db.creditCards.toArray(), [], []);
  const categories = useLiveQuery(() => db.categories.toArray(), [], []);
  const costCenters = useLiveQuery(() => db.costCenters.toArray(), [], []);
  const transactions = useLiveQuery(
    () => db.transactions.orderBy('dueDate').reverse().toArray(),
    [],
    []
  );
  const snapshots = useLiveQuery(() => db.snapshots.orderBy('month').toArray(), [], []);
  const ofxImports = useLiveQuery(() => db.ofxImports.orderBy('createdAt').reverse().toArray(), [], []);

  return {
    accounts,
    creditCards,
    categories,
    costCenters,
    transactions,
    snapshots,
    ofxImports
  };
}
