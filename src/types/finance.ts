export type UserRole = 'admin' | 'financeiro' | 'comercial';

export interface UserSession {
  email: string;
  name: string;
  picture?: string;
  role: UserRole;
}

export type AccountType = 'checking' | 'savings' | 'cash' | 'investment';

export interface BankAccount {
  id: string;
  name: string;
  bankName: string;
  type: AccountType;
  initialBalanceCents: number;
  ofxBankId?: string;
  ofxAccountId?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreditCard {
  id: string;
  name: string;
  brand: string;
  limitCents: number;
  closingDay: number; // 1-31
  dueDay: number; // 1-31
  accountId: string; // Conta bancária vinculada para pagamento da fatura
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type DreGroup =
  | 'receita_bruta'
  | 'deducoes_impostos'
  | 'custos_variaveis'
  | 'despesas_operacionais'
  | 'resultado_financeiro'
  | 'investimentos_distribuicao'
  | 'transferencia';

export interface Category {
  id: string;
  name: string;
  dreGroup: DreGroup;
  type: 'income' | 'expense' | 'both';
  color: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CostCenter {
  id: string;
  name: string;
  code: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type TransactionType = 'income' | 'expense' | 'transfer';
export type TransactionStatus = 'pending' | 'settled' | 'cancelled';
export type RecurrenceFrequency = 'none' | 'weekly' | 'monthly' | 'yearly';

export interface Transaction {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  description: string;
  amountCents: number; // sempre positivo
  competenceDate: string; // YYYY-MM-DD (regime de competência)
  dueDate: string; // YYYY-MM-DD (vencimento / previsão)
  settledDate: string | null; // YYYY-MM-DD (baixa / regime de caixa)
  accountId: string; // conta origem (ou conta principal da receita/despesa)
  destinationAccountId?: string | null; // preenchido apenas para type === 'transfer'
  creditCardId?: string | null; // se lançado no cartão de crédito
  invoiceMonth?: string | null; // YYYY-MM da fatura do cartão
  categoryId: string;
  costCenterId?: string | null;
  partnerId?: string | null;
  installmentGroupId?: string | null;
  installmentNumber?: number | null;
  installmentTotal?: number | null;
  recurrenceFrequency?: RecurrenceFrequency;
  recurrenceGroupId?: string | null;
  ofxFitId?: string | null;
  ofxImportId?: string | null;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Attachment {
  id: string;
  transactionId: string;
  fileName: string;
  mimeType: string;
  size: number;
  blob: Blob;
  createdAt: string;
}

export interface OfxImport {
  id: string;
  fileName: string;
  accountId: string;
  bankId?: string;
  acctId?: string;
  startDate?: string;
  endDate?: string;
  ledgerBalanceCents?: number;
  totalTransactions: number;
  importedCount: number;
  matchedCount: number;
  createdAt: string;
}

export interface BalanceSheetSnapshot {
  id: string;
  month: string; // YYYY-MM
  grossDebtCents: number; // Dívida Bruta
  equityCents: number; // Patrimônio Líquido
  currentAssetsCents: number; // Ativo Circulante
  currentLiabilitiesCents: number; // Passivo Circulante
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type PartnerRole = 'customer' | 'supplier' | 'both';

export interface Partner {
  id: string;
  name: string;
  role: PartnerRole;
  document?: string; // CPF/CNPJ
  email?: string;
  phone?: string;
  notes?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetItem {
  id: string;
  month: string; // YYYY-MM
  categoryId: string;
  costCenterId?: string | null;
  targetCents: number;
  createdAt: string;
  updatedAt: string;
}

export interface ClosedMonth {
  month: string; // YYYY-MM (primary key)
  closedBy: string;
  closedAt: string;
}

export interface FinanceSettings {
  id: string; // 'default'
  emergencyReserveMonths: number;
  updatedAt: string;
}

export interface OfxRule {
  id: string;
  keyword: string; // substring case-insensitive na descrição do OFX
  type: 'income' | 'expense' | 'both';
  categoryId: string;
  partnerId?: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}
