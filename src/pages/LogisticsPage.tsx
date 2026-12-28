import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileWarning,
  Fuel,
  HeartPulse,
  MapPin,
  Pencil,
  Plus,
  Printer,
  Route,
  ShieldAlert,
  Truck,
  Wrench
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { useAuth } from '../contexts/AuthContext';
import {
  clonePassengersForDailyTrip,
  computeChecklistIntelligence,
  computeLogisticsMetrics,
  computePredictedMaintenances,
  normalizePlate,
  resolvePassengerPaymentStatus,
  summarizeRoutePayments,
  validatePassengerRouteEligibility
} from '../lib/logistics';
import { buildFormattedDocumentHtml, openFormattedPdfWindow } from '../lib/pdfDocument';
import { formatBRL, formatDateBR, parseBRLInput, todayISO } from '../lib/format';
import { Modal } from '../components/Modal';
import type {
  Employee,
  MaintenanceKind,
  RoutePassenger,
  RoutePurpose,
  TrafficFineStatus,
  Vehicle,
  VehicleChecklist,
  VehicleFuelType,
  VehicleMaintenance,
  VehicleRoute,
  VehicleStatus,
  VehicleType
} from '../types/finance';

type LogisticsTab = 'vehicles' | 'maintenances' | 'routes' | 'fuel' | 'fines';

const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  carro: 'Carro',
  van: 'Van / Furgão',
  micro_onibus: 'Micro-ônibus',
  onibus: 'Ônibus',
  caminhao: 'Caminhão',
  moto: 'Moto',
  utilitario: 'Utilitário'
};

const VEHICLE_STATUS_META: Record<VehicleStatus, { label: string; cls: string }> = {
  available: { label: 'Disponível', cls: 'bg-emerald-500/20 text-emerald-400' },
  in_route: { label: 'Em Percurso', cls: 'bg-cyan-500/20 text-cyan-400' },
  maintenance: { label: 'Em Manutenção', cls: 'bg-amber-500/20 text-amber-400' },
  inactive: { label: 'Inativo', cls: 'bg-slate-500/20 text-slate-400' }
};

const PURPOSE_LABELS: Record<RoutePurpose, string> = {
  entrega: 'Entrega',
  visita_tecnica: 'Visita Técnica',
  coleta: 'Coleta',
  administrativo: 'Administrativo',
  escolar: 'Escolar (Crianças)',
  excursao_fretamento: 'Excursão / Fretamento'
};

export function LogisticsPage() {
  const { user } = useAuth();
  const {
    vehicles,
    maintenancePlans,
    vehicleMaintenances,
    vehicleChecklists,
    vehicleRoutes,
    fuelLogs,
    trafficFines,
    transactions,
    employees,
    partners,
    workOrders,
    fieldVisits,
    costCenters,
    accounts,
    categories,
    purchaseRequisitions,
    financeSettings
  } = useFinanceData();

  const today = todayISO();
  const isAdmin = user?.role === 'admin';
  const [tab, setTab] = useState<LogisticsTab>('vehicles');
  const [feedback, setFeedback] = useState<string | null>(null);

  const metrics = useMemo(
    () =>
      computeLogisticsMetrics({
        vehicles,
        plans: maintenancePlans,
        maintenances: vehicleMaintenances,
        checklists: vehicleChecklists,
        routes: vehicleRoutes,
        fuelLogs,
        fines: trafficFines,
        employees,
        transactions,
        warnKm: financeSettings?.logisticsMaintWarnKm ?? 1000,
        warnDays: financeSettings?.logisticsMaintWarnDays ?? 15,
        docWarnDays: financeSettings?.logisticsDocWarnDays ?? 30,
        today
      }),
    [
      vehicles,
      maintenancePlans,
      vehicleMaintenances,
      vehicleChecklists,
      vehicleRoutes,
      fuelLogs,
      trafficFines,
      employees,
      transactions,
      financeSettings,
      today
    ]
  );

  const checklistIntel = useMemo(
    () =>
      computeChecklistIntelligence({
        vehicles,
        checklists: vehicleChecklists,
        maintenances: vehicleMaintenances,
        routes: vehicleRoutes,
        fuelLogs,
        employees,
        fuelDropPct: financeSettings?.logisticsFuelDropPct ?? 15,
        correctiveBenchmarkCents: financeSettings?.logisticsCorrectiveBenchmarkCents ?? 950_00,
        today
      }),
    [
      vehicles,
      vehicleChecklists,
      vehicleMaintenances,
      vehicleRoutes,
      fuelLogs,
      employees,
      financeSettings,
      today
    ]
  );

  const [viewingChecklist, setViewingChecklist] = useState<VehicleChecklist | null>(null);

  const handleCreatePreventiveFromAlert = async (
    vehicleId: string,
    title: string,
    description: string
  ) => {
    const vehicle = vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) return;
    const now = new Date().toISOString();
    const code = nextCode('MAN', vehicleMaintenances);
    await db.vehicleMaintenances.put({
      id: crypto.randomUUID(),
      code,
      vehicleId,
      kind: 'preventive',
      status: 'scheduled',
      title,
      description,
      scheduledDate: today,
      odometerKm: vehicle.odometerKm,
      costCents: 0,
      createdAt: now,
      updatedAt: now
    });
    setFeedback(`Preventiva prioritária ${code} agendada para ${vehicle.plate}.`);
  };

  // Modal: Vehicle
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [vPlate, setVPlate] = useState('');
  const [vModel, setVModel] = useState('');
  const [vBrand, setVBrand] = useState('');
  const [vYear, setVYear] = useState(String(new Date().getFullYear()));
  const [vType, setVType] = useState<VehicleType>('van');
  const [vFuel, setVFuel] = useState<VehicleFuelType>('flex');
  const [vOdometer, setVOdometer] = useState('0');
  const [vCostCenterId, setVCostCenterId] = useState('cc-operacoes');
  const [vCrlv, setVCrlv] = useState('');
  const [vIpva, setVIpva] = useState('');
  const [vInsurance, setVInsurance] = useState('');
  const [vInsuranceCo, setVInsuranceCo] = useState('');
  const [vCapacity, setVCapacity] = useState('');
  const [vSchoolInsp, setVSchoolInsp] = useState('');
  const [vTachograph, setVTachograph] = useState('');
  const [vAntt, setVAntt] = useState('');
  const [vAppIns, setVAppIns] = useState('');

  // Modal: Maintenance Plan
  const [planModalVehicle, setPlanModalVehicle] = useState<Vehicle | null>(null);
  const [planTitle, setPlanTitle] = useState('');
  const [planIntervalKm, setPlanIntervalKm] = useState('10000');
  const [planIntervalDays, setPlanIntervalDays] = useState('180');
  const [planLastKm, setPlanLastKm] = useState('0');
  const [planLastDate, setPlanLastDate] = useState(today);
  const [planEstCost, setPlanEstCost] = useState('450,00');

  // Modal: Maintenance Order
  const [maintModalOpen, setMaintModalOpen] = useState(false);
  const [mVehicleId, setMVehicleId] = useState('');
  const [mKind, setMKind] = useState<MaintenanceKind>('preventive');
  const [mTitle, setMTitle] = useState('');
  const [mDesc, setMDesc] = useState('');
  const [mDate, setMDate] = useState(today);
  const [mWorkshop, setMWorkshop] = useState('');
  const [mCostInput, setMCostInput] = useState('0,00');

  // Modal: Complete Maintenance
  const [completingMaint, setCompletingMaint] = useState<VehicleMaintenance | null>(null);
  const [cmCostInput, setCmCostInput] = useState('0,00');
  const [cmOdometer, setCmOdometer] = useState('0');
  const [cmWorkshop, setCmWorkshop] = useState('');
  const [cmPostFinance, setCmPostFinance] = useState(true);
  const [cmCreateReq, setCmCreateReq] = useState(false);

  // Modal: Start Route
  const [routeModalOpen, setRouteModalOpen] = useState(false);
  const [rVehicleId, setRVehicleId] = useState('');
  const [rDriverId, setRDriverId] = useState('');
  const [rOrigin, setROrigin] = useState('Matriz');
  const [rDestination, setRDestination] = useState('');
  const [rPurpose, setRPurpose] = useState<RoutePurpose>('entrega');
  const [rMonitorName, setRMonitorName] = useState('');
  const [rIsRecurringTemplate, setRIsRecurringTemplate] = useState(false);
  const [rWorkOrderId, setRWorkOrderId] = useState('');

  // Modal: Manifesto de Passageiros / Embarque
  const [manifestRouteId, setManifestRouteId] = useState<string | null>(null);
  const [pName, setPName] = useState('');
  const [pDoc, setPDoc] = useState('');
  const [pSeat, setPSeat] = useState('');
  const [pFeeInput, setPFeeInput] = useState('350,00');
  const [pIsMinor, setPIsMinor] = useState(false);
  const [pGuardianName, setPGuardianName] = useState('');
  const [pGuardianPhone, setPGuardianPhone] = useState('');
  const [rFieldVisitId, setRFieldVisitId] = useState('');
  const [rPartnerId, setRPartnerId] = useState('');
  const [rOverrideReason, setROverrideReason] = useState('');
  const [rNotes, setRNotes] = useState('');

  // Modal: Finish Route
  const [finishingRoute, setFinishingRoute] = useState<VehicleRoute | null>(null);
  const [frEndOdometer, setFrEndOdometer] = useState('');

  // Modal: Fuel Log
  const [fuelModalOpen, setFuelModalOpen] = useState(false);
  const [fVehicleId, setFVehicleId] = useState('');
  const [fDriverId, setFDriverId] = useState('');
  const [fDate, setFDate] = useState(today);
  const [fOdometer, setFOdometer] = useState('0');
  const [fLiters, setFLiters] = useState('40');
  const [fCostInput, setFCostInput] = useState('240,00');
  const [fStation, setFStation] = useState('');
  const [fPostFinance, setFPostFinance] = useState(true);

  // Modal: Fine
  const [fineModalOpen, setFineModalOpen] = useState(false);
  const [tfVehicleId, setTfVehicleId] = useState('');
  const [tfDriverId, setTfDriverId] = useState('');
  const [tfDate, setTfDate] = useState(today);
  const [tfDueDate, setTfDueDate] = useState(today);
  const [tfDesc, setTfDesc] = useState('');
  const [tfPoints, setTfPoints] = useState('4');
  const [tfAmountInput, setTfAmountInput] = useState('195,23');
  const [tfPostFinance, setTfPostFinance] = useState(true);

  // Modal: Driver CNH quick edit
  const [editingDriver, setEditingDriver] = useState<Employee | null>(null);
  const [dCode, setDCode] = useState('');
  const [dCnhCat, setDCnhCat] = useState('B');
  const [dCnhExp, setDCnhExp] = useState('');
  const [dCnhEar, setDCnhEar] = useState(false);
  const [dSchoolCourse, setDSchoolCourse] = useState('');
  const [dPassengerCourse, setDPassengerCourse] = useState('');

  const activeDrivers = useMemo(
    () => employees.filter((e) => e.active),
    [employees]
  );

  const nextCode = (prefix: string, items: Array<{ code?: string }>) => {
    let max = 0;
    const re = new RegExp(`^${prefix}-(\\d+)$`, 'i');
    for (const item of items) {
      const m = (item.code || '').match(re);
      if (m) max = Math.max(max, Number(m[1]) || 0);
    }
    return `${prefix}-${max + 1}`;
  };

  const handleCopyPortalLink = async () => {
    const url = `${window.location.origin}/?portal=motorista`;
    try {
      await navigator.clipboard.writeText(url);
      setFeedback(`Link do Portal do Motorista copiado: ${url}`);
    } catch {
      setFeedback(`Link do Portal do Motorista: ${url}`);
    }
  };

  const openNewVehicle = () => {
    setEditingVehicle(null);
    setVPlate('');
    setVModel('');
    setVBrand('');
    setVYear(String(new Date().getFullYear()));
    setVType('van');
    setVFuel('flex');
    setVOdometer('0');
    setVCostCenterId(costCenters[0]?.id || 'cc-operacoes');
    setVCrlv('');
    setVIpva('');
    setVInsurance('');
    setVInsuranceCo('');
    setVCapacity('');
    setVSchoolInsp('');
    setVTachograph('');
    setVAntt('');
    setVAppIns('');
    setVehicleModalOpen(true);
  };

  const openEditVehicle = (v: Vehicle) => {
    setEditingVehicle(v);
    setVPlate(v.plate);
    setVModel(v.model);
    setVBrand(v.brand || '');
    setVYear(v.year ? String(v.year) : '');
    setVType(v.type);
    setVFuel(v.fuelType);
    setVOdometer(String(v.odometerKm));
    setVCostCenterId(v.costCenterId || 'cc-operacoes');
    setVCrlv(v.crlvExpiresAt || '');
    setVIpva(v.ipvaExpiresAt || '');
    setVInsurance(v.insuranceExpiresAt || '');
    setVInsuranceCo(v.insuranceCompany || '');
    setVCapacity(v.passengerCapacity ? String(v.passengerCapacity) : '');
    setVSchoolInsp(v.schoolInspectionExpiresAt || '');
    setVTachograph(v.tachographExpiresAt || '');
    setVAntt(v.anttLicenseExpiresAt || '');
    setVAppIns(v.appInsuranceExpiresAt || '');
    setVehicleModalOpen(true);
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    const normPlate = normalizePlate(vPlate);
    if (!normPlate || !vModel.trim()) return;
    const now = new Date().toISOString();
    const payload: Omit<Vehicle, 'id' | 'createdAt'> = {
      code: editingVehicle?.code || nextCode('VEI', vehicles),
      plate: normPlate,
      model: vModel.trim(),
      brand: vBrand.trim() || undefined,
      year: vYear ? Number(vYear) : undefined,
      type: vType,
      fuelType: vFuel,
      odometerKm: Math.max(0, Math.round(Number(vOdometer) || 0)),
      passengerCapacity: vCapacity ? Math.max(1, Math.round(Number(vCapacity) || 0)) : undefined,
      status: editingVehicle?.status || 'available',
      costCenterId: vCostCenterId || null,
      crlvExpiresAt: vCrlv || undefined,
      ipvaExpiresAt: vIpva || undefined,
      insuranceExpiresAt: vInsurance || undefined,
      insuranceCompany: vInsuranceCo.trim() || undefined,
      schoolInspectionExpiresAt: vSchoolInsp || undefined,
      tachographExpiresAt: vTachograph || undefined,
      anttLicenseExpiresAt: vAntt || undefined,
      appInsuranceExpiresAt: vAppIns || undefined,
      active: editingVehicle ? editingVehicle.active : true,
      updatedAt: now
    };
    if (editingVehicle) {
      await db.vehicles.update(editingVehicle.id, payload);
      setFeedback(`Veículo ${payload.plate} atualizado.`);
    } else {
      await db.vehicles.put({ id: crypto.randomUUID(), ...payload, createdAt: now });
      setFeedback(`Veículo ${payload.code} (${payload.plate}) cadastrado.`);
    }
    setVehicleModalOpen(false);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planModalVehicle || !planTitle.trim()) return;
    const now = new Date().toISOString();
    await db.maintenancePlans.put({
      id: crypto.randomUUID(),
      vehicleId: planModalVehicle.id,
      title: planTitle.trim(),
      intervalKm: Math.max(0, Math.round(Number(planIntervalKm) || 0)) || undefined,
      intervalDays: Math.max(0, Math.round(Number(planIntervalDays) || 0)) || undefined,
      lastDoneKm: Math.max(0, Math.round(Number(planLastKm) || 0)),
      lastDoneDate: planLastDate || today,
      estimatedCostCents: parseBRLInput(planEstCost),
      active: true,
      createdAt: now,
      updatedAt: now
    });
    setPlanModalVehicle(null);
    setFeedback('Plano preventivo cadastrado para o veículo.');
  };

  const handleScheduleFromPredicted = async (
    vehicle: Vehicle,
    planId: string,
    title: string,
    estCostCents?: number
  ) => {
    const now = new Date().toISOString();
    const code = nextCode('MAN', vehicleMaintenances);
    await db.vehicleMaintenances.put({
      id: crypto.randomUUID(),
      code,
      vehicleId: vehicle.id,
      planId,
      kind: 'preventive',
      status: 'scheduled',
      title,
      scheduledDate: today,
      odometerKm: vehicle.odometerKm,
      costCents: estCostCents || 0,
      createdAt: now,
      updatedAt: now
    });
    setFeedback(`Manutenção ${code} (${title}) agendada para ${vehicle.plate}.`);
  };

  const handleSaveMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mVehicleId || !mTitle.trim()) return;
    const now = new Date().toISOString();
    const code = nextCode('MAN', vehicleMaintenances);
    await db.vehicleMaintenances.put({
      id: crypto.randomUUID(),
      code,
      vehicleId: mVehicleId,
      kind: mKind,
      status: 'scheduled',
      title: mTitle.trim(),
      description: mDesc.trim() || undefined,
      scheduledDate: mDate || today,
      workshopName: mWorkshop.trim() || undefined,
      costCents: parseBRLInput(mCostInput),
      createdAt: now,
      updatedAt: now
    });
    setMaintModalOpen(false);
    setFeedback(`Manutenção ${code} agendada.`);
  };

  const createFinanceExpense = async (params: {
    description: string;
    amountCents: number;
    dueDate: string;
    costCenterId?: string | null;
  }): Promise<string | null> => {
    if (params.amountCents <= 0) return null;
    const now = new Date().toISOString();
    const txId = crypto.randomUUID();
    const accountId = accounts[0]?.id || 'acc-principal';
    const expCatId =
      categories.find((c) => c.type === 'expense' && c.name.toLowerCase().includes('manut'))?.id ||
      categories.find((c) => c.type === 'expense')?.id ||
      '';
    await db.transactions.put({
      id: txId,
      type: 'expense',
      status: 'pending',
      description: params.description,
      amountCents: params.amountCents,
      competenceDate: params.dueDate,
      dueDate: params.dueDate,
      settledDate: null,
      accountId,
      categoryId: expCatId,
      costCenterId: params.costCenterId || 'cc-operacoes',
      createdAt: now,
      updatedAt: now
    });
    return txId;
  };

  const handleCompleteMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingMaint) return;
    const now = new Date().toISOString();
    const costCents = parseBRLInput(cmCostInput);
    const odo = Math.max(0, Math.round(Number(cmOdometer) || 0));
    const vehicle = vehicles.find((v) => v.id === completingMaint.vehicleId);

    let transactionId: string | null = null;
    if (cmPostFinance && costCents > 0) {
      transactionId = await createFinanceExpense({
        description: `Manutenção ${completingMaint.code} (${vehicle?.plate || ''}): ${completingMaint.title}`,
        amountCents: costCents,
        dueDate: today,
        costCenterId: vehicle?.costCenterId
      });
    }

    let requisitionId: string | null = null;
    if (cmCreateReq) {
      const reqCode = nextCode('REQ', purchaseRequisitions);
      requisitionId = crypto.randomUUID();
      await db.purchaseRequisitions.put({
        id: requisitionId,
        code: reqCode,
        title: `Peças/Serviço: ${completingMaint.title} (${vehicle?.plate || ''})`,
        catalogItemId: null,
        quantity: 1,
        urgency: completingMaint.kind === 'corrective' ? 'high' : 'medium',
        costCenterId: vehicle?.costCenterId || 'cc-operacoes',
        requester: user?.name || user?.email || 'Logística',
        neededByDate: today,
        justification: `Manutenção ${completingMaint.code} no veículo ${vehicle?.plate || ''}.`,
        status: 'pending',
        createdAt: now,
        updatedAt: now
      });
    }

    await db.vehicleMaintenances.update(completingMaint.id, {
      status: 'completed',
      completedDate: today,
      odometerKm: odo || completingMaint.odometerKm,
      workshopName: cmWorkshop.trim() || completingMaint.workshopName,
      costCents,
      transactionId,
      requisitionId,
      updatedAt: now
    });

    if (completingMaint.planId) {
      await db.maintenancePlans.update(completingMaint.planId, {
        lastDoneKm: odo || vehicle?.odometerKm || 0,
        lastDoneDate: today,
        updatedAt: now
      });
    }
    if (vehicle) {
      await db.vehicles.update(vehicle.id, {
        odometerKm: Math.max(vehicle.odometerKm, odo),
        status: vehicle.status === 'maintenance' ? 'available' : vehicle.status,
        updatedAt: now
      });
    }

    setCompletingMaint(null);
    setFeedback(`Manutenção ${completingMaint.code} concluída!`);
  };

  // Route blocking check
  const selectedRouteVehicle = vehicles.find((v) => v.id === rVehicleId);
  const selectedRouteDriver = activeDrivers.find((d) => d.id === rDriverId);
  const latestRouteChecklist = useMemo(() => {
    if (!rVehicleId) return null;
    return (
      vehicleChecklists
        .filter((c) => c.vehicleId === rVehicleId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] || null
    );
  }, [rVehicleId, vehicleChecklists]);

  const routeBlockReasons = useMemo(() => {
    const reasons: string[] = [];
    if (selectedRouteDriver?.cnhExpiresAt && selectedRouteDriver.cnhExpiresAt < today) {
      reasons.push(`CNH vencida em ${formatDateBR(selectedRouteDriver.cnhExpiresAt)}`);
    }
    if (latestRouteChecklist?.overallStatus === 'blocked') {
      reasons.push('Último checklist do veículo está BLOQUEADO por defeito crítico');
    }
    if (selectedRouteVehicle && selectedRouteDriver) {
      reasons.push(
        ...validatePassengerRouteEligibility({
          vehicle: selectedRouteVehicle,
          driver: selectedRouteDriver,
          purpose: rPurpose,
          today
        })
      );
    }
    return reasons;
  }, [selectedRouteDriver, selectedRouteVehicle, latestRouteChecklist, rPurpose, today]);

  const handleStartRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRouteVehicle || !selectedRouteDriver || !rDestination.trim()) return;
    if (routeBlockReasons.length > 0 && (!isAdmin || !rOverrideReason.trim())) return;

    const now = new Date().toISOString();
    const code = nextCode('ROT', vehicleRoutes);
    await db.transaction('rw', [db.vehicleRoutes, db.vehicles], async () => {
      await db.vehicleRoutes.put({
        id: crypto.randomUUID(),
        code,
        vehicleId: selectedRouteVehicle.id,
        driverEmployeeId: selectedRouteDriver.id,
        driverName: selectedRouteDriver.name,
        monitorName: rMonitorName.trim() || undefined,
        isRecurringTemplate: rIsRecurringTemplate,
        checklistId: latestRouteChecklist?.id || null,
        origin: rOrigin.trim() || 'Matriz',
        destination: rDestination.trim(),
        purpose: rPurpose,
        passengers: [],
        workOrderId: rWorkOrderId || null,
        fieldVisitId: rFieldVisitId || null,
        partnerId: rPartnerId || null,
        status: 'in_progress',
        startOdometerKm: selectedRouteVehicle.odometerKm,
        startedAt: now,
        adminOverrideReason: routeBlockReasons.length > 0 ? rOverrideReason.trim() : undefined,
        notes: rNotes.trim() || undefined,
        createdAt: now,
        updatedAt: now
      });
      await db.vehicles.update(selectedRouteVehicle.id, {
        status: 'in_route',
        updatedAt: now
      });
    });

    setRouteModalOpen(false);
    setRDestination('');
    setROverrideReason('');
    setRNotes('');
    setFeedback(`Percurso ${code} iniciado (${selectedRouteVehicle.plate}).`);
  };

  const handleFinishRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!finishingRoute) return;
    const endKm = Math.max(
      finishingRoute.startOdometerKm,
      Math.round(Number(frEndOdometer) || finishingRoute.startOdometerKm)
    );
    const dist = Math.max(0, endKm - finishingRoute.startOdometerKm);
    const now = new Date().toISOString();

    await db.transaction('rw', [db.vehicleRoutes, db.vehicles], async () => {
      await db.vehicleRoutes.update(finishingRoute.id, {
        status: 'completed',
        endOdometerKm: endKm,
        distanceKm: dist,
        endedAt: now,
        updatedAt: now
      });
      const v = vehicles.find((item) => item.id === finishingRoute.vehicleId);
      if (v) {
        await db.vehicles.update(v.id, {
          odometerKm: Math.max(v.odometerKm, endKm),
          status: v.status === 'in_route' ? 'available' : v.status,
          updatedAt: now
        });
      }
    });

    setFinishingRoute(null);
    setFeedback(`Percurso ${finishingRoute.code} concluído (+${dist} km).`);
  };

  const handlePrintRomaneio = (route: VehicleRoute) => {
    const vehicle = vehicles.find((v) => v.id === route.vehicleId);
    const partner = route.partnerId ? partners.find((p) => p.id === route.partnerId) : undefined;
    const checklist = route.checklistId
      ? vehicleChecklists.find((c) => c.id === route.checklistId)
      : undefined;

    const html = buildFormattedDocumentHtml({
      settings: financeSettings,
      kind: 'logistics_romaneio',
      documentSubtitle: `${route.code} • ${PURPOSE_LABELS[route.purpose]}`,
      metaPairs: [
        {
          label: 'Veículo',
          value: vehicle ? `${vehicle.code} (${vehicle.plate}) — ${vehicle.model}` : '—'
        },
        { label: 'Motorista', value: route.driverName },
        ...(route.monitorName ? [{ label: 'Monitor / Guia', value: route.monitorName }] : []),
        { label: 'Origem → Destino', value: `${route.origin} → ${route.destination}` },
        { label: 'Cliente', value: partner?.name || 'Uso Interno' }
      ],
      columns:
        route.passengers && route.passengers.length > 0
          ? ['Poltrona', 'Passageiro / Criança', 'Documento / Responsável', 'Embarque Ida / Volta']
          : ['Item de Conferência', 'Registro'],
      rows:
        route.passengers && route.passengers.length > 0
          ? route.passengers.map((p) => [
              p.seatNumber || '—',
              p.name,
              p.isMinor
                ? `Menor • Resp: ${p.guardianName || '—'} (${p.guardianPhone || '—'})`
                : p.document || '—',
              `Ida: ${p.boardedOutbound ? 'OK' : 'Pend.'} / Volta: ${p.boardedReturn ? 'OK' : 'Pend.'}`
            ])
          : [
              ['Hodômetro Saída', `${route.startOdometerKm.toLocaleString('pt-BR')} km`],
              [
                'Hodômetro Chegada',
                route.endOdometerKm
                  ? `${route.endOdometerKm.toLocaleString('pt-BR')} km`
                  : 'Em percurso'
              ],
              [
                'Distância Percorrida',
                route.distanceKm !== undefined ? `${route.distanceKm.toLocaleString('pt-BR')} km` : '—'
              ],
              [
                'Checklist Pré-Viagem',
                checklist ? checklist.overallStatus.toUpperCase() : 'Não vinculado'
              ]
            ],
      totals: [
        {
          label: 'Status do Percurso',
          value: route.status === 'completed' ? 'Concluído' : 'Em Percurso',
          highlight: true
        }
      ],
      extraNotes: route.notes,
      vars: { cliente: partner?.name || route.driverName }
    });
    openFormattedPdfWindow(html);
  };

  const handleSaveFuelLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const vehicle = vehicles.find((v) => v.id === fVehicleId);
    const totalCostCents = parseBRLInput(fCostInput);
    const liters = Number(fLiters) || 0;
    if (!vehicle || liters <= 0 || totalCostCents <= 0) return;

    const now = new Date().toISOString();
    const odo = Math.max(vehicle.odometerKm, Math.round(Number(fOdometer) || vehicle.odometerKm));
    const driver = activeDrivers.find((d) => d.id === fDriverId);

    let transactionId: string | null = null;
    if (fPostFinance) {
      transactionId = await createFinanceExpense({
        description: `Abastecimento ${vehicle.plate} (${liters.toFixed(1)}L)`,
        amountCents: totalCostCents,
        dueDate: fDate,
        costCenterId: vehicle.costCenterId
      });
    }

    await db.fuelLogs.put({
      id: crypto.randomUUID(),
      vehicleId: vehicle.id,
      driverEmployeeId: driver?.id || null,
      driverName: driver?.name,
      date: fDate,
      odometerKm: odo,
      liters,
      totalCostCents,
      fuelType: vehicle.fuelType,
      stationName: fStation.trim() || undefined,
      fullTank: true,
      transactionId,
      createdAt: now
    });
    if (odo > vehicle.odometerKm) {
      await db.vehicles.update(vehicle.id, { odometerKm: odo, updatedAt: now });
    }
    setFuelModalOpen(false);
    setFeedback(`Abastecimento registrado para ${vehicle.plate}.`);
  };

  const handleSaveFine = async (e: React.FormEvent) => {
    e.preventDefault();
    const vehicle = vehicles.find((v) => v.id === tfVehicleId);
    const amountCents = parseBRLInput(tfAmountInput);
    if (!vehicle || !tfDesc.trim() || amountCents <= 0) return;

    const now = new Date().toISOString();
    const driver = activeDrivers.find((d) => d.id === tfDriverId);
    let transactionId: string | null = null;
    if (tfPostFinance) {
      transactionId = await createFinanceExpense({
        description: `Multa ${vehicle.plate}: ${tfDesc.trim()}`,
        amountCents,
        dueDate: tfDueDate,
        costCenterId: vehicle.costCenterId
      });
    }

    await db.trafficFines.put({
      id: crypto.randomUUID(),
      vehicleId: vehicle.id,
      driverEmployeeId: driver?.id || null,
      driverName: driver?.name,
      infractionDate: tfDate,
      dueDate: tfDueDate,
      description: tfDesc.trim(),
      points: Math.max(0, Math.round(Number(tfPoints) || 0)),
      amountCents,
      status: 'pending',
      transactionId,
      createdAt: now,
      updatedAt: now
    });
    setFineModalOpen(false);
    setTfDesc('');
    setFeedback(`Multa registrada para ${vehicle.plate}.`);
  };

  const handleSaveDriverCnh = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDriver) return;
    await db.employees.update(editingDriver.id, {
      driverCode: dCode.trim() ? dCode.trim().toUpperCase() : undefined,
      cnhCategory: dCnhCat.trim() ? dCnhCat.trim().toUpperCase() : undefined,
      cnhExpiresAt: dCnhExp || undefined,
      cnhEar: dCnhEar,
      schoolCourseExpiresAt: dSchoolCourse || undefined,
      passengerCourseExpiresAt: dPassengerCourse || undefined,
      updatedAt: new Date().toISOString()
    });
    setEditingDriver(null);
    setFeedback(`Dados de motorista de ${editingDriver.name} atualizados.`);
  };

  const manifestRoute = useMemo(
    () => vehicleRoutes.find((r) => r.id === manifestRouteId) || null,
    [vehicleRoutes, manifestRouteId]
  );

  const handleAddPassenger = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manifestRoute || !pName.trim()) return;
    const v = vehicles.find((item) => item.id === manifestRoute.vehicleId);
    const currentList = manifestRoute.passengers || [];
    if (v?.passengerCapacity && currentList.length >= v.passengerCapacity) {
      setFeedback(`Lotação máxima atingida (${v.passengerCapacity} assentos).`);
      return;
    }
    const nextPassenger: RoutePassenger = {
      id: crypto.randomUUID(),
      name: pName.trim(),
      document: pDoc.trim() || undefined,
      seatNumber: pSeat.trim() || undefined,
      isMinor: pIsMinor,
      guardianName: pIsMinor ? pGuardianName.trim() || undefined : undefined,
      guardianPhone: pIsMinor ? pGuardianPhone.trim() || undefined : undefined,
      feeCents: parseBRLInput(pFeeInput) || undefined,
      paymentStatus: 'pending',
      boardedOutbound: false,
      disembarkedOutbound: false,
      boardedReturn: false,
      disembarkedReturn: false
    };
    await db.vehicleRoutes.update(manifestRoute.id, {
      passengers: [...currentList, nextPassenger],
      updatedAt: new Date().toISOString()
    });
    setPName('');
    setPDoc('');
    setPSeat('');
    setPIsMinor(false);
    setPGuardianName('');
    setPGuardianPhone('');
  };

  const togglePassengerFlag = async (
    passengerId: string,
    field: 'boardedOutbound' | 'disembarkedOutbound' | 'boardedReturn' | 'disembarkedReturn'
  ) => {
    if (!manifestRoute) return;
    const updated = (manifestRoute.passengers || []).map((p) =>
      p.id === passengerId ? { ...p, [field]: !p[field] } : p
    );
    await db.vehicleRoutes.update(manifestRoute.id, {
      passengers: updated,
      updatedAt: new Date().toISOString()
    });
  };

  const handleRemovePassenger = async (passengerId: string) => {
    if (!manifestRoute) return;
    const updated = (manifestRoute.passengers || []).filter((p) => p.id !== passengerId);
    await db.vehicleRoutes.update(manifestRoute.id, {
      passengers: updated,
      updatedAt: new Date().toISOString()
    });
  };

  const handleGenerateDailyTrip = async (templateRoute: VehicleRoute) => {
    const v = vehicles.find((item) => item.id === templateRoute.vehicleId);
    if (!v) return;
    const now = new Date().toISOString();
    const code = nextCode('ROT', vehicleRoutes);
    const newId = crypto.randomUUID();
    await db.transaction('rw', [db.vehicleRoutes, db.vehicles], async () => {
      await db.vehicleRoutes.put({
        id: newId,
        code,
        vehicleId: templateRoute.vehicleId,
        driverEmployeeId: templateRoute.driverEmployeeId,
        driverName: templateRoute.driverName,
        monitorName: templateRoute.monitorName,
        templateRouteId: templateRoute.id,
        isRecurringTemplate: false,
        origin: templateRoute.origin,
        destination: templateRoute.destination,
        purpose: templateRoute.purpose,
        passengers: clonePassengersForDailyTrip(templateRoute.passengers),
        status: 'in_progress',
        startOdometerKm: v.odometerKm,
        startedAt: now,
        notes: `Gerado da turma fixa ${templateRoute.code}`,
        createdAt: now,
        updatedAt: now
      });
      await db.vehicles.update(v.id, { status: 'in_route', updatedAt: now });
    });
    setManifestRouteId(newId);
    setFeedback(
      `Viagem do dia ${code} criada com ${templateRoute.passengers?.length || 0} passageiro(s) pré-carregados.`
    );
  };

  const handleGeneratePassengerCharges = async () => {
    if (!manifestRoute) return;
    const list = manifestRoute.passengers || [];
    const pendingToCharge = list.filter((p) => (p.feeCents || 0) > 0 && !p.transactionId);
    if (pendingToCharge.length === 0) {
      setFeedback('Todos os passageiros com valor já possuem cobrança gerada no Financeiro.');
      return;
    }
    const now = new Date().toISOString();
    const accountId = accounts[0]?.id || 'acc-principal';
    const incCatId = categories.find((c) => c.type === 'income')?.id || '';
    const v = vehicles.find((item) => item.id === manifestRoute.vehicleId);

    const txByPassengerId = new Map<string, string>();
    await db.transaction('rw', [db.transactions, db.vehicleRoutes], async () => {
      for (const p of pendingToCharge) {
        const txId = crypto.randomUUID();
        txByPassengerId.set(p.id, txId);
        await db.transactions.put({
          id: txId,
          type: 'income',
          status: 'pending',
          description: `${PURPOSE_LABELS[manifestRoute.purpose]} (${manifestRoute.code}) — ${p.name}`,
          amountCents: p.feeCents || 0,
          competenceDate: today,
          dueDate: today,
          settledDate: null,
          accountId,
          categoryId: incCatId,
          costCenterId: v?.costCenterId || 'cc-operacoes',
          createdAt: now,
          updatedAt: now
        });
      }
      const updated = list.map((p) =>
        txByPassengerId.has(p.id)
          ? { ...p, transactionId: txByPassengerId.get(p.id)!, paymentStatus: 'pending' as const }
          : p
      );
      await db.vehicleRoutes.update(manifestRoute.id, {
        passengers: updated,
        updatedAt: now
      });
    });
    setFeedback(`${pendingToCharge.length} cobrança(s) gerada(s) no Financeiro!`);
  };

  const handleMarkPassengerPaid = async (passengerId: string) => {
    if (!manifestRoute) return;
    const now = new Date().toISOString();
    const target = (manifestRoute.passengers || []).find((p) => p.id === passengerId);
    if (!target) return;
    await db.transaction('rw', [db.transactions, db.vehicleRoutes], async () => {
      if (target.transactionId) {
        await db.transactions.update(target.transactionId, {
          status: 'settled',
          settledDate: today,
          updatedAt: now
        });
      }
      const updated = (manifestRoute.passengers || []).map((p) =>
        p.id === passengerId ? { ...p, paymentStatus: 'paid' as const } : p
      );
      await db.vehicleRoutes.update(manifestRoute.id, {
        passengers: updated,
        updatedAt: now
      });
    });
  };

  return (
    <div className="space-y-6">
      {/* Header + Portal Motorista */}
      <div className="surface-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-primary-theme flex items-center gap-2">
            <Truck className="w-5 h-5 text-cyan-400" />
            Logística, Frota &amp; Manutenção Preventiva
          </h2>
          <p className="text-base text-secondary-theme">
            Controle de veículos, saúde preditiva (km/tempo), percursos e checklists de motoristas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyPortalLink()}
            className="inline-flex items-center gap-1.5 rounded-xl surface-elevated text-cyan-400 font-semibold text-base px-4 py-2.5"
          >
            <Copy className="w-4 h-4" />
            Link Portal Motorista (Sem Login)
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-base text-emerald-300 flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-emerald-400 font-bold">
            ×
          </button>
        </div>
      )}

      {/* Alertas Preditivos (Reincidência de Checklist & Queda de Consumo) */}
      {(checklistIntel.recurrenceAlerts.length > 0 || checklistIntel.fuelAnomalyAlerts.length > 0) && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2.5">
          <div className="font-semibold text-amber-300 flex items-center gap-2 text-base">
            <HeartPulse className="w-5 h-5 text-amber-400" />
            Inteligência Preditiva: Sinais Precoces Detectados ({checklistIntel.recurrenceAlerts.length + checklistIntel.fuelAnomalyAlerts.length})
          </div>
          <div className="space-y-2">
            {checklistIntel.recurrenceAlerts.map((al) => (
              <div
                key={`${al.vehicleId}-${al.itemKey}`}
                className="surface-card rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-base"
              >
                <div>
                  <span className="font-mono font-bold text-cyan-400 mr-2">{al.plate}</span>
                  <span className="font-semibold text-primary-theme">
                    Reincidência ({al.occurrences}x Atenção): {al.itemLabel}
                  </span>
                  {al.latestNote && <span className="text-muted-theme ml-2">• {al.latestNote}</span>}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handleCreatePreventiveFromAlert(
                      al.vehicleId,
                      `Preventiva Prioritária: ${al.itemLabel}`,
                      `Sinal precoce detectado ${al.occurrences}x em checklists (${al.latestNote || al.group}).`
                    )
                  }
                  className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-semibold"
                >
                  Agendar Preventiva
                </button>
              </div>
            ))}
            {checklistIntel.fuelAnomalyAlerts.map((fa) => (
              <div
                key={`fuel-${fa.vehicleId}`}
                className="surface-card rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-base"
              >
                <div>
                  <span className="font-mono font-bold text-cyan-400 mr-2">{fa.plate}</span>
                  <span className="font-semibold text-primary-theme">
                    Queda de {fa.dropPct}% no consumo ({fa.latestKmPerLiter} vs {fa.historicalKmPerLiter} km/L) + alerta em {fa.relatedIssueLabel}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handleCreatePreventiveFromAlert(
                      fa.vehicleId,
                      `Inspeção Eficiência & Consumo — ${fa.plate}`,
                      `Queda de ${fa.dropPct}% no km/L correlacionada com ${fa.relatedIssueLabel}.`
                    )
                  }
                  className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-semibold"
                >
                  Agendar Inspeção
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Abas */}
      <div className="surface-card rounded-2xl p-2 flex flex-wrap gap-2">
        {(
          [
            { id: 'vehicles', label: 'Veículos & Saúde', icon: Truck },
            { id: 'maintenances', label: 'Manutenções', icon: Wrench },
            { id: 'routes', label: 'Percursos & Checklists', icon: Route },
            { id: 'fuel', label: 'Abastecimento & Custos', icon: Fuel },
            { id: 'fines', label: 'Multas, Docs & CNH', icon: FileWarning }
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition-colors ${
                active
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-secondary-theme hover:text-primary-theme hover:bg-slate-800/30'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ABA 1: VEÍCULOS & SAÚDE */}
      {tab === 'vehicles' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Frota Ativa</div>
              <p className="text-2xl font-bold text-primary-theme mt-2">{metrics.activeVehicles}</p>
              <p className="text-base text-muted-theme mt-1">
                {metrics.availableCount} disp. • {metrics.inRouteCount} em rota • {metrics.maintenanceCount} manut.
              </p>
            </div>
            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Saúde Média da Frota</div>
              <p className="text-2xl font-bold text-emerald-400 mt-2">
                {metrics.avgHealthScore !== null ? `${metrics.avgHealthScore}/100` : '—'}
              </p>
              <p className="text-base text-muted-theme mt-1">
                Disponibilidade: {metrics.fleetAvailabilityPct !== null ? `${Math.round(metrics.fleetAvailabilityPct)}%` : '—'}
              </p>
            </div>
            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Revisões Previstas</div>
              <p className="text-2xl font-bold text-amber-400 mt-2">
                {metrics.overduePreventiveCount} vencida(s)
              </p>
              <p className="text-base text-muted-theme mt-1">
                {metrics.soonPreventiveCount} próxima(s) (≤1.000 km ou 15d)
              </p>
            </div>
            <div className="surface-card rounded-2xl p-5">
              <div className="text-secondary-theme text-base">Custo/km &amp; Consumo</div>
              <p className="text-2xl font-bold text-cyan-400 mt-2">
                {metrics.costPerKmCents !== null ? `${formatBRL(metrics.costPerKmCents)}/km` : '—'}
              </p>
              <p className="text-base text-muted-theme mt-1">
                Média: {metrics.avgKmPerLiter !== null ? `${metrics.avgKmPerLiter} km/L` : '—'}
              </p>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={openNewVehicle}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2.5"
            >
              <Plus className="w-4 h-4" />
              Novo Veículo
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {metrics.vehicleSummaries.map(({ vehicle, health, predicted, kmPerLiter }) => (
              <div key={vehicle.id} className="surface-card rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-cyan-400">{vehicle.code}</span>
                      <span className="px-2.5 py-0.5 rounded-lg surface-elevated font-mono font-bold text-primary-theme">
                        {vehicle.plate}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-lg text-base font-semibold ${VEHICLE_STATUS_META[vehicle.status].cls}`}
                      >
                        {VEHICLE_STATUS_META[vehicle.status].label}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-primary-theme mt-1">
                      {vehicle.brand ? `${vehicle.brand} ` : ''}
                      {vehicle.model} {vehicle.year || ''}
                    </h3>
                    <p className="text-base text-secondary-theme">
                      {VEHICLE_TYPE_LABELS[vehicle.type]} • Hodômetro:{' '}
                      <strong>{vehicle.odometerKm.toLocaleString('pt-BR')} km</strong>
                      {kmPerLiter !== null && ` • ${kmPerLiter} km/L`}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <div
                      className={`px-3 py-2 rounded-xl border text-center ${
                        health.status === 'saudavel'
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                          : health.status === 'atencao'
                            ? 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                            : 'border-rose-500/30 bg-rose-500/10 text-rose-400'
                      }`}
                    >
                      <div className="text-xl font-extrabold leading-none">{health.score}</div>
                      <div className="text-base leading-none mt-0.5">Saúde</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditVehicle(vehicle)}
                      className="p-2 rounded-xl surface-elevated text-secondary-theme hover:text-primary-theme"
                      title="Editar Veículo"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Próximas Manutenções Previstas do Veículo */}
                <div className="surface-elevated rounded-xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-primary-theme flex items-center gap-1.5 text-base">
                      <HeartPulse className="w-4 h-4 text-cyan-400" />
                      Próximas Manutenções Previstas
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPlanModalVehicle(vehicle);
                        setPlanTitle('');
                        setPlanLastKm(String(vehicle.odometerKm));
                        setPlanLastDate(today);
                      }}
                      className="text-cyan-400 font-semibold text-base hover:underline"
                    >
                      + Plano
                    </button>
                  </div>
                  {predicted.length === 0 ? (
                    <p className="text-base text-muted-theme">
                      Nenhum plano preventivo cadastrado.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {predicted.map((p) => (
                        <div
                          key={p.plan.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-base"
                        >
                          <span className="text-primary-theme">{p.plan.title}</span>
                          <div className="flex items-center gap-2">
                            <span
                              className={
                                p.urgency === 'overdue'
                                  ? 'text-rose-400 font-semibold'
                                  : p.urgency === 'soon'
                                    ? 'text-amber-400 font-semibold'
                                    : 'text-secondary-theme'
                              }
                            >
                              {p.kmRemaining !== null && `${p.kmRemaining.toLocaleString('pt-BR')} km`}
                              {p.kmRemaining !== null && p.daysRemaining !== null && ' • '}
                              {p.daysRemaining !== null && `${p.daysRemaining}d`}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void handleScheduleFromPredicted(
                                  vehicle,
                                  p.plan.id,
                                  p.plan.title,
                                  p.plan.estimatedCostCents
                                )
                              }
                              className="px-2.5 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-400 font-semibold"
                            >
                              Agendar
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ABA 2: MANUTENÇÕES AGENDADAS & PREVISTAS */}
      {tab === 'maintenances' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center flex-wrap gap-3">
            <h3 className="text-lg font-semibold text-primary-theme">
              Manutenções Agendadas, Corretivas &amp; Previstas
            </h3>
            <button
              type="button"
              onClick={() => {
                setMVehicleId(vehicles[0]?.id || '');
                setMKind('preventive');
                setMTitle('');
                setMDesc('');
                setMDate(today);
                setMWorkshop('');
                setMCostInput('0,00');
                setMaintModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base px-4 py-2.5"
            >
              <Plus className="w-4 h-4" />
              Agendar Manutenção
            </button>
          </div>

          {/* Previstas pelos planos */}
          <div className="surface-card rounded-2xl p-5 space-y-3">
            <h4 className="font-semibold text-primary-theme flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-400" />
              Manutenções Previstas (Motor Híbrido: KM ou Tempo)
            </h4>
            <div className="space-y-2">
              {vehicles.flatMap((v) =>
                computePredictedMaintenances(v, maintenancePlans, today)
                  .filter((p) => p.urgency !== 'ok')
                  .map((p) => (
                    <div
                      key={`${v.id}-${p.plan.id}`}
                      className="surface-elevated rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-base"
                    >
                      <div>
                        <span className="font-mono font-bold text-cyan-400 mr-2">{v.plate}</span>
                        <span className="font-semibold text-primary-theme">{p.plan.title}</span>
                        <span className="ml-2 text-muted-theme">
                          ({p.kmRemaining !== null ? `${p.kmRemaining} km` : ''}
                          {p.daysRemaining !== null ? ` / ${p.daysRemaining} dias` : ''})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void handleScheduleFromPredicted(
                            v,
                            p.plan.id,
                            p.plan.title,
                            p.plan.estimatedCostCents
                          )
                        }
                        className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-semibold"
                      >
                        Converter em Ordem Agendada
                      </button>
                    </div>
                  ))
              )}
              {metrics.overduePreventiveCount + metrics.soonPreventiveCount === 0 && (
                <p className="text-base text-muted-theme">
                  Nenhuma revisão preventiva vencida ou próxima no momento.
                </p>
              )}
            </div>
          </div>

          {/* Ordens de Manutenção */}
          <div className="surface-card rounded-2xl p-5 space-y-3">
            <h4 className="font-semibold text-primary-theme">Ordens de Manutenção</h4>
            {vehicleMaintenances.length === 0 ? (
              <p className="text-base text-muted-theme">Nenhuma manutenção registrada.</p>
            ) : (
              <div className="space-y-3">
                {vehicleMaintenances.map((m) => {
                  const v = vehicles.find((item) => item.id === m.vehicleId);
                  return (
                    <div
                      key={m.id}
                      className="surface-elevated rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-cyan-400">{m.code}</span>
                          <span className="font-semibold text-primary-theme">{m.title}</span>
                          <span
                            className={`px-2 py-0.5 rounded-lg text-base font-semibold ${
                              m.kind === 'corrective'
                                ? 'bg-rose-500/20 text-rose-400'
                                : 'bg-cyan-500/20 text-cyan-400'
                            }`}
                          >
                            {m.kind === 'corrective' ? 'Corretiva' : 'Preventiva'}
                          </span>
                          <span className="px-2 py-0.5 rounded-lg surface-card text-secondary-theme text-base">
                            {m.status === 'completed'
                              ? 'Concluída'
                              : m.status === 'scheduled'
                                ? 'Agendada'
                                : m.status}
                          </span>
                        </div>
                        <p className="text-base text-secondary-theme">
                          Veículo: {v ? `${v.plate} (${v.model})` : '—'} • Data:{' '}
                          {formatDateBR(m.completedDate || m.scheduledDate || m.createdAt)} • Valor:{' '}
                          <strong>{formatBRL(m.costCents)}</strong>
                          {m.workshopName && ` • Oficina: ${m.workshopName}`}
                        </p>
                        {m.description && (
                          <p className="text-base text-muted-theme">{m.description}</p>
                        )}
                      </div>

                      {m.status !== 'completed' && m.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => {
                            setCompletingMaint(m);
                            setCmCostInput((m.costCents / 100).toFixed(2).replace('.', ','));
                            setCmOdometer(String(v?.odometerKm || m.odometerKm || 0));
                            setCmWorkshop(m.workshopName || '');
                            setCmPostFinance(true);
                            setCmCreateReq(
                              m.costCents >= (financeSettings?.purchaseApprovalLimitCents ?? 2000_00)
                            );
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Concluir
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 3: PERCURSOS & CHECKLISTS */}
      {tab === 'routes' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center flex-wrap gap-3">
            <h3 className="text-lg font-semibold text-primary-theme">
              Percursos, Motoristas &amp; Romaneios
            </h3>
            <button
              type="button"
              onClick={() => {
                setRVehicleId(vehicles.find((v) => v.status === 'available')?.id || vehicles[0]?.id || '');
                setRDriverId(activeDrivers.find((d) => d.driverCode)?.id || activeDrivers[0]?.id || '');
                setRouteModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base px-4 py-2.5"
            >
              <Plus className="w-4 h-4" />
              Iniciar Percurso
            </button>
          </div>

          <div className="surface-card rounded-2xl p-5 space-y-3">
            {vehicleRoutes.length === 0 ? (
              <p className="text-base text-muted-theme">Nenhum percurso registrado ainda.</p>
            ) : (
              <div className="space-y-3">
                {vehicleRoutes.map((r) => {
                  const v = vehicles.find((item) => item.id === r.vehicleId);
                  return (
                    <div
                      key={r.id}
                      className="surface-elevated rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-cyan-400">{r.code}</span>
                          <span className="font-semibold text-primary-theme flex items-center gap-1">
                            <MapPin className="w-4 h-4 text-emerald-400" />
                            {r.origin} → {r.destination}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-lg text-base font-semibold ${
                              r.status === 'completed'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : 'bg-cyan-500/20 text-cyan-400'
                            }`}
                          >
                            {r.status === 'completed' ? 'Concluído' : 'Em Percurso'}
                          </span>
                          {r.isRecurringTemplate && (
                            <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 text-amber-400 text-base font-semibold">
                              Turma Fixa
                            </span>
                          )}
                        </div>
                        <p className="text-base text-secondary-theme">
                          Veículo: {v ? `${v.plate} (${v.model})` : '—'} • Motorista:{' '}
                          <strong>{r.driverName}</strong>
                          {r.monitorName && ` • Monitor: ${r.monitorName}`} •{' '}
                          {PURPOSE_LABELS[r.purpose]} • Saída:{' '}
                          {r.startOdometerKm.toLocaleString('pt-BR')} km
                          {r.endOdometerKm !== undefined &&
                            ` → Chegada: ${r.endOdometerKm.toLocaleString('pt-BR')} km (${r.distanceKm} km)`}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {r.isRecurringTemplate && (
                          <button
                            type="button"
                            onClick={() => void handleGenerateDailyTrip(r)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-base"
                          >
                            <Plus className="w-4 h-4" />
                            Gerar Viagem de Hoje
                          </button>
                        )}
                        {(r.purpose === 'escolar' ||
                          r.purpose === 'excursao_fretamento' ||
                          (r.passengers && r.passengers.length > 0)) && (
                          <button
                            type="button"
                            onClick={() => setManifestRouteId(r.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-500/15 text-cyan-400 font-semibold text-base"
                          >
                            Passageiros ({r.passengers?.length || 0}
                            {v?.passengerCapacity ? `/${v.passengerCapacity}` : ''})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handlePrintRomaneio(r)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl surface-card text-secondary-theme hover:text-primary-theme text-base"
                        >
                          <Printer className="w-4 h-4" />
                          {r.passengers && r.passengers.length > 0 ? 'Manifesto PDF' : 'Romaneio PDF'}
                        </button>
                        {r.status === 'in_progress' && (
                          <button
                            type="button"
                            onClick={() => {
                              setFinishingRoute(r);
                              setFrEndOdometer(String(r.startOdometerKm));
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Encerrar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Checklists Recebidos */}
          <div className="surface-card rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold text-primary-theme flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-cyan-400" />
                Checklists Veiculares Recebidos (Portal do Motorista &amp; Interno)
              </h4>
              {checklistIntel.driverCompliance30d.some((d) => d.nonCompliant) && (
                <span className="px-3 py-1 rounded-xl bg-amber-500/15 text-amber-400 text-base font-semibold">
                  Pendências 30d:{' '}
                  {checklistIntel.driverCompliance30d
                    .filter((d) => d.nonCompliant)
                    .map((d) => d.driverName)
                    .join(', ')}
                </span>
              )}
            </div>
            {vehicleChecklists.length === 0 ? (
              <p className="text-base text-muted-theme">Nenhum checklist enviado ainda.</p>
            ) : (
              <div className="space-y-2.5">
                {vehicleChecklists.slice(0, 20).map((chk) => (
                  <div
                    key={chk.id}
                    className="surface-elevated rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-base"
                  >
                    <div>
                      <span className="font-mono font-bold text-cyan-400 mr-2">{chk.plate}</span>
                      <span className="font-semibold text-primary-theme">{chk.driverName}</span>
                      {chk.driverCode && (
                        <span className="ml-1.5 text-muted-theme font-mono">({chk.driverCode})</span>
                      )}
                      <span className="text-muted-theme ml-2">
                        • {chk.odometerKm.toLocaleString('pt-BR')} km •{' '}
                        {formatDateBR(chk.createdAt)}
                      </span>
                      {chk.notes && <p className="text-secondary-theme mt-0.5">{chk.notes}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-lg font-semibold ${
                          chk.overallStatus === 'approved'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : chk.overallStatus === 'attention'
                              ? 'bg-amber-500/20 text-amber-400'
                              : 'bg-rose-500/20 text-rose-400'
                        }`}
                      >
                        {chk.overallStatus === 'approved'
                          ? 'Aprovado'
                          : chk.overallStatus === 'attention'
                            ? 'Atenção'
                            : 'Bloqueado'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setViewingChecklist(chk)}
                        className="px-3 py-1 rounded-lg surface-card text-cyan-400 font-semibold hover:underline"
                      >
                        Ver Respostas
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 4: ABASTECIMENTO & CUSTOS */}
      {tab === 'fuel' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center flex-wrap gap-3">
            <h3 className="text-lg font-semibold text-primary-theme">
              Abastecimentos &amp; Consumo da Frota
            </h3>
            <button
              type="button"
              onClick={() => {
                const v = vehicles[0];
                setFVehicleId(v?.id || '');
                setFOdometer(String(v?.odometerKm || 0));
                setFuelModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base px-4 py-2.5"
            >
              <Plus className="w-4 h-4" />
              Registrar Abastecimento
            </button>
          </div>

          <div className="surface-card rounded-2xl p-5">
            {fuelLogs.length === 0 ? (
              <p className="text-base text-muted-theme">Nenhum abastecimento registrado.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-base">
                  <thead>
                    <tr className="border-b border-slate-800 text-secondary-theme">
                      <th className="py-2 pr-3">Data</th>
                      <th className="py-2 px-3">Veículo</th>
                      <th className="py-2 px-3">Motorista</th>
                      <th className="py-2 px-3">Hodômetro</th>
                      <th className="py-2 px-3">Litros</th>
                      <th className="py-2 px-3">R$/L</th>
                      <th className="py-2 pl-3">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fuelLogs.map((f) => {
                      const v = vehicles.find((item) => item.id === f.vehicleId);
                      const pricePerLiter = f.liters > 0 ? Math.round(f.totalCostCents / f.liters) : 0;
                      return (
                        <tr key={f.id} className="border-b border-slate-800/60">
                          <td className="py-2.5 pr-3 text-secondary-theme">{formatDateBR(f.date)}</td>
                          <td className="py-2.5 px-3 font-semibold text-primary-theme">
                            {v ? `${v.plate} — ${v.model}` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-secondary-theme">{f.driverName || '—'}</td>
                          <td className="py-2.5 px-3 font-mono text-primary-theme">
                            {f.odometerKm.toLocaleString('pt-BR')} km
                          </td>
                          <td className="py-2.5 px-3 text-primary-theme">{f.liters.toFixed(1)} L</td>
                          <td className="py-2.5 px-3 text-cyan-400">{formatBRL(pricePerLiter)}</td>
                          <td className="py-2.5 pl-3 font-semibold text-emerald-400">
                            {formatBRL(f.totalCostCents)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 5: MULTAS, DOCUMENTOS & CNH */}
      {tab === 'fines' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center flex-wrap gap-3">
            <h3 className="text-lg font-semibold text-primary-theme">
              Multas, Documentos Veiculares &amp; CNH dos Motoristas
            </h3>
            <button
              type="button"
              onClick={() => {
                setTfVehicleId(vehicles[0]?.id || '');
                setTfDriverId(activeDrivers[0]?.id || '');
                setFineModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base px-4 py-2.5"
            >
              <Plus className="w-4 h-4" />
              Registrar Multa
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Motoristas & CNH */}
            <div className="surface-card rounded-2xl p-5 space-y-3">
              <h4 className="font-semibold text-primary-theme">
                Motoristas, Códigos (Portal) &amp; CNH
              </h4>
              <div className="space-y-2">
                {activeDrivers.map((emp) => {
                  const expired = Boolean(emp.cnhExpiresAt && emp.cnhExpiresAt < today);
                  return (
                    <div
                      key={emp.id}
                      className="surface-elevated rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-base"
                    >
                      <div>
                        <span className="font-semibold text-primary-theme">{emp.name}</span>
                        {emp.driverCode && (
                          <span className="ml-2 px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-400 font-mono">
                            {emp.driverCode}
                          </span>
                        )}
                        <p className="text-secondary-theme">
                          CNH: {emp.cnhCategory || '—'} • Vencimento:{' '}
                          <span className={expired ? 'text-rose-400 font-semibold' : ''}>
                            {emp.cnhExpiresAt ? formatDateBR(emp.cnhExpiresAt) : 'Não informado'}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDriver(emp);
                          setDCode(emp.driverCode || '');
                          setDCnhCat(emp.cnhCategory || 'B');
                          setDCnhExp(emp.cnhExpiresAt || '');
                          setDCnhEar(Boolean(emp.cnhEar));
                          setDSchoolCourse(emp.schoolCourseExpiresAt || '');
                          setDPassengerCourse(emp.passengerCourseExpiresAt || '');
                        }}
                        className="px-3 py-1 rounded-lg surface-card text-cyan-400 font-semibold"
                      >
                        Editar CNH/Cód
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Multas */}
            <div className="surface-card rounded-2xl p-5 space-y-3">
              <h4 className="font-semibold text-primary-theme">Infrações &amp; Multas</h4>
              {trafficFines.length === 0 ? (
                <p className="text-base text-muted-theme">Nenhuma multa registrada.</p>
              ) : (
                <div className="space-y-2.5">
                  {trafficFines.map((tf) => {
                    const v = vehicles.find((item) => item.id === tf.vehicleId);
                    return (
                      <div
                        key={tf.id}
                        className="surface-elevated rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-base"
                      >
                        <div>
                          <span className="font-mono font-bold text-cyan-400 mr-2">
                            {v?.plate || '—'}
                          </span>
                          <span className="font-semibold text-primary-theme">{tf.description}</span>
                          <p className="text-secondary-theme">
                            {tf.driverName || 'Sem motorista'} • {tf.points} pts • Venc:{' '}
                            {formatDateBR(tf.dueDate)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-rose-400">{formatBRL(tf.amountCents)}</span>
                          <select
                            value={tf.status}
                            onChange={(e) =>
                              void db.trafficFines.update(tf.id, {
                                status: e.target.value as TrafficFineStatus,
                                updatedAt: new Date().toISOString()
                              })
                            }
                            className="surface-card rounded-lg px-2 py-1 text-primary-theme"
                          >
                            <option value="pending">Pendente</option>
                            <option value="paid">Paga</option>
                            <option value="appealing">Em Recurso</option>
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Veículo */}
      <Modal
        open={vehicleModalOpen}
        onClose={() => setVehicleModalOpen(false)}
        title={editingVehicle ? `Editar ${editingVehicle.code}` : 'Cadastrar Veículo'}
      >
        <form onSubmit={(e) => void handleSaveVehicle(e)} className="space-y-4 text-base">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Placa *</label>
              <input
                required
                type="text"
                value={vPlate}
                onChange={(e) => setVPlate(e.target.value.toUpperCase())}
                placeholder="ABC1D23"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Modelo *</label>
              <input
                required
                type="text"
                value={vModel}
                onChange={(e) => setVModel(e.target.value)}
                placeholder="Fiorino 1.4 Endurance"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Marca</label>
              <input
                type="text"
                value={vBrand}
                onChange={(e) => setVBrand(e.target.value)}
                placeholder="Fiat"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Ano</label>
              <input
                type="number"
                value={vYear}
                onChange={(e) => setVYear(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Tipo</label>
              <select
                value={vType}
                onChange={(e) => setVType(e.target.value as VehicleType)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {Object.entries(VEHICLE_TYPE_LABELS).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Combustível</label>
              <select
                value={vFuel}
                onChange={(e) => setVFuel(e.target.value as VehicleFuelType)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="flex">Flex</option>
                <option value="gasolina">Gasolina</option>
                <option value="etanol">Etanol</option>
                <option value="diesel">Diesel</option>
                <option value="eletrico">Elétrico</option>
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Hodômetro Atual (km)</label>
              <input
                type="number"
                min={0}
                value={vOdometer}
                onChange={(e) => setVOdometer(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Centro de Custo</label>
              <select
                value={vCostCenterId}
                onChange={(e) => setVCostCenterId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {costCenters.map((cc) => (
                  <option key={cc.id} value={cc.id}>
                    {cc.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Venc. CRLV</label>
              <input
                type="date"
                value={vCrlv}
                onChange={(e) => setVCrlv(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Venc. IPVA</label>
              <input
                type="date"
                value={vIpva}
                onChange={(e) => setVIpva(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Venc. Seguro</label>
              <input
                type="date"
                value={vInsurance}
                onChange={(e) => setVInsurance(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Seguradora</label>
              <input
                type="text"
                value={vInsuranceCo}
                onChange={(e) => setVInsuranceCo(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Capacidade (Assentos)</label>
              <input
                type="number"
                min={1}
                value={vCapacity}
                onChange={(e) => setVCapacity(e.target.value)}
                placeholder="Ex.: 15, 28, 46"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Vistoria Escolar</label>
              <input
                type="date"
                value={vSchoolInsp}
                onChange={(e) => setVSchoolInsp(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Aferição Tacógrafo</label>
              <input
                type="date"
                value={vTachograph}
                onChange={(e) => setVTachograph(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">ANTT / EMTU (Fretamento)</label>
              <input
                type="date"
                value={vAntt}
                onChange={(e) => setVAntt(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Seguro APP Passageiros</label>
              <input
                type="date"
                value={vAppIns}
                onChange={(e) => setVAppIns(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setVehicleModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Salvar Veículo
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: Plano Preventivo */}
      <Modal
        open={Boolean(planModalVehicle)}
        onClose={() => setPlanModalVehicle(null)}
        title={`Novo Plano Preventivo — ${planModalVehicle?.plate || ''}`}
      >
        <form onSubmit={(e) => void handleSavePlan(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Serviço Preventivo *</label>
            <input
              required
              type="text"
              value={planTitle}
              onChange={(e) => setPlanTitle(e.target.value)}
              placeholder="Ex.: Troca de Óleo & Filtro"
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Intervalo (km)</label>
              <input
                type="number"
                min={0}
                value={planIntervalKm}
                onChange={(e) => setPlanIntervalKm(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Intervalo (dias)</label>
              <input
                type="number"
                min={0}
                value={planIntervalDays}
                onChange={(e) => setPlanIntervalDays(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Último KM realizado</label>
              <input
                type="number"
                min={0}
                value={planLastKm}
                onChange={(e) => setPlanLastKm(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Última Data</label>
              <input
                type="date"
                value={planLastDate}
                onChange={(e) => setPlanLastDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Custo Estimado (R$)</label>
            <input
              type="text"
              value={planEstCost}
              onChange={(e) => setPlanEstCost(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPlanModalVehicle(null)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Salvar Plano
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: Nova Manutenção */}
      <Modal
        open={maintModalOpen}
        onClose={() => setMaintModalOpen(false)}
        title="Agendar Manutenção"
      >
        <form onSubmit={(e) => void handleSaveMaintenance(e)} className="space-y-4 text-base">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Veículo *</label>
              <select
                required
                value={mVehicleId}
                onChange={(e) => setMVehicleId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plate} — {v.model}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Tipo</label>
              <select
                value={mKind}
                onChange={(e) => setMKind(e.target.value as MaintenanceKind)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="preventive">Preventiva</option>
                <option value="corrective">Corretiva</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Título *</label>
            <input
              required
              type="text"
              value={mTitle}
              onChange={(e) => setMTitle(e.target.value)}
              placeholder="Ex.: Troca de pastilhas de freio"
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Data Agendada</label>
              <input
                type="date"
                value={mDate}
                onChange={(e) => setMDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Oficina</label>
              <input
                type="text"
                value={mWorkshop}
                onChange={(e) => setMWorkshop(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Custo Previsto (R$)</label>
              <input
                type="text"
                value={mCostInput}
                onChange={(e) => setMCostInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Descrição</label>
            <textarea
              rows={2}
              value={mDesc}
              onChange={(e) => setMDesc(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMaintModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Agendar
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: Concluir Manutenção */}
      <Modal
        open={Boolean(completingMaint)}
        onClose={() => setCompletingMaint(null)}
        title={`Concluir ${completingMaint?.code || ''}`}
      >
        <form onSubmit={(e) => void handleCompleteMaintenance(e)} className="space-y-4 text-base">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Custo Final (R$)</label>
              <input
                type="text"
                value={cmCostInput}
                onChange={(e) => setCmCostInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Hodômetro (km)</label>
              <input
                type="number"
                value={cmOdometer}
                onChange={(e) => setCmOdometer(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Oficina</label>
              <input
                type="text"
                value={cmWorkshop}
                onChange={(e) => setCmWorkshop(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-primary-theme cursor-pointer">
            <input
              type="checkbox"
              checked={cmPostFinance}
              onChange={(e) => setCmPostFinance(e.target.checked)}
              className="rounded"
            />
            Lançar despesa automaticamente no Financeiro (Contas a Pagar)
          </label>
          <label className="flex items-center gap-2 text-primary-theme cursor-pointer">
            <input
              type="checkbox"
              checked={cmCreateReq}
              onChange={(e) => setCmCreateReq(e.target.checked)}
              className="rounded"
            />
            Gerar Requisição de Compra vinculada (peças / serviços)
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCompletingMaint(null)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Concluir Manutenção
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: Iniciar Percurso */}
      <Modal
        open={routeModalOpen}
        onClose={() => setRouteModalOpen(false)}
        title="Iniciar Percurso / Entrega"
      >
        <form onSubmit={(e) => void handleStartRoute(e)} className="space-y-4 text-base">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Veículo *</label>
              <select
                required
                value={rVehicleId}
                onChange={(e) => setRVehicleId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plate} — {v.model} ({v.odometerKm} km)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Motorista *</label>
              <select
                required
                value={rDriverId}
                onChange={(e) => setRDriverId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {activeDrivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} {d.driverCode ? `(${d.driverCode})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Origem *</label>
              <input
                required
                type="text"
                value={rOrigin}
                onChange={(e) => setROrigin(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Destino *</label>
              <input
                required
                type="text"
                value={rDestination}
                onChange={(e) => setRDestination(e.target.value)}
                placeholder="Ex.: Clínica Vida — Unidade Centro"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Finalidade</label>
              <select
                value={rPurpose}
                onChange={(e) => setRPurpose(e.target.value as RoutePurpose)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {Object.entries(PURPOSE_LABELS).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Cliente (Opcional)</label>
              <select
                value={rPartnerId}
                onChange={(e) => setRPartnerId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="">— Sem vínculo —</option>
                {partners
                  .filter((p) => p.role === 'customer' || p.role === 'both')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Ordem de Serviço (Opcional)</label>
              <select
                value={rWorkOrderId}
                onChange={(e) => setRWorkOrderId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="">— Nenhuma —</option>
                {workOrders.map((wo) => (
                  <option key={wo.id} value={wo.id}>
                    {wo.code} — {wo.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Visita a Campo (Opcional)</label>
              <select
                value={rFieldVisitId}
                onChange={(e) => setRFieldVisitId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="">— Nenhuma —</option>
                {fieldVisits.map((fv) => (
                  <option key={fv.id} value={fv.id}>
                    {fv.title} ({formatDateBR(fv.visitDate)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {routeBlockReasons.length > 0 && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 space-y-2 text-rose-400">
              <div className="flex items-center gap-2 font-semibold">
                <ShieldAlert className="w-5 h-5" />
                Saída Bloqueada: {routeBlockReasons.join(' • ')}
              </div>
              {isAdmin ? (
                <input
                  required
                  type="text"
                  value={rOverrideReason}
                  onChange={(e) => setROverrideReason(e.target.value)}
                  placeholder="Override Admin: informe a justificativa para liberar..."
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                />
              ) : (
                <p>Apenas um Admin pode liberar percurso com restrição.</p>
              )}
            </div>
          )}

          <div>
            <label className="block text-secondary-theme mb-1">Monitor / Guia (Escolar / Excursão)</label>
            <input
              type="text"
              value={rMonitorName}
              onChange={(e) => setRMonitorName(e.target.value)}
              placeholder="Opcional: nome do monitor ou guia da viagem"
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>

          <label className="flex items-center gap-2 text-primary-theme cursor-pointer">
            <input
              type="checkbox"
              checked={rIsRecurringTemplate}
              onChange={(e) => setRIsRecurringTemplate(e.target.checked)}
              className="rounded"
            />
            Salvar como Turma / Rota Fixa Recorrente (para gerar viagem diária em 1 clique)
          </label>

          <div>
            <label className="block text-secondary-theme mb-1">Observações</label>
            <input
              type="text"
              value={rNotes}
              onChange={(e) => setRNotes(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRouteModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={routeBlockReasons.length > 0 && !isAdmin}
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold disabled:opacity-40"
            >
              Iniciar Percurso
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: Encerrar Percurso */}
      <Modal
        open={Boolean(finishingRoute)}
        onClose={() => setFinishingRoute(null)}
        title={`Encerrar ${finishingRoute?.code || ''}`}
      >
        <form onSubmit={(e) => void handleFinishRoute(e)} className="space-y-4 text-base">
          <p className="text-secondary-theme">
            Hodômetro na saída: <strong>{finishingRoute?.startOdometerKm.toLocaleString('pt-BR')} km</strong>
          </p>
          <div>
            <label className="block text-secondary-theme mb-1">Hodômetro na Chegada (km) *</label>
            <input
              required
              type="number"
              min={finishingRoute?.startOdometerKm || 0}
              value={frEndOdometer}
              onChange={(e) => setFrEndOdometer(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme font-mono"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFinishingRoute(null)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Encerrar Percurso
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: Abastecimento */}
      <Modal
        open={fuelModalOpen}
        onClose={() => setFuelModalOpen(false)}
        title="Registrar Abastecimento"
      >
        <form onSubmit={(e) => void handleSaveFuelLog(e)} className="space-y-4 text-base">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Veículo *</label>
              <select
                required
                value={fVehicleId}
                onChange={(e) => {
                  setFVehicleId(e.target.value);
                  const v = vehicles.find((item) => item.id === e.target.value);
                  if (v) setFOdometer(String(v.odometerKm));
                }}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plate} — {v.model}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Motorista</label>
              <select
                value={fDriverId}
                onChange={(e) => setFDriverId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="">— Selecionar —</option>
                {activeDrivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Data</label>
              <input
                type="date"
                value={fDate}
                onChange={(e) => setFDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Hodômetro (km)</label>
              <input
                type="number"
                value={fOdometer}
                onChange={(e) => setFOdometer(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Litros *</label>
              <input
                required
                type="number"
                step="0.1"
                value={fLiters}
                onChange={(e) => setFLiters(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Valor Total (R$) *</label>
              <input
                required
                type="text"
                value={fCostInput}
                onChange={(e) => setFCostInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Posto</label>
            <input
              type="text"
              value={fStation}
              onChange={(e) => setFStation(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <label className="flex items-center gap-2 text-primary-theme cursor-pointer">
            <input
              type="checkbox"
              checked={fPostFinance}
              onChange={(e) => setFPostFinance(e.target.checked)}
              className="rounded"
            />
            Lançar despesa automaticamente no Financeiro
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFuelModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Salvar
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: Multa */}
      <Modal
        open={fineModalOpen}
        onClose={() => setFineModalOpen(false)}
        title="Registrar Multa de Trânsito"
      >
        <form onSubmit={(e) => void handleSaveFine(e)} className="space-y-4 text-base">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Veículo *</label>
              <select
                required
                value={tfVehicleId}
                onChange={(e) => setTfVehicleId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plate} — {v.model}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Motorista</label>
              <select
                value={tfDriverId}
                onChange={(e) => setTfDriverId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="">— Selecionar —</option>
                {activeDrivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Data Infração</label>
              <input
                type="date"
                value={tfDate}
                onChange={(e) => setTfDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Vencimento</label>
              <input
                type="date"
                value={tfDueDate}
                onChange={(e) => setTfDueDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Pontos</label>
              <input
                type="number"
                value={tfPoints}
                onChange={(e) => setTfPoints(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Valor (R$) *</label>
              <input
                required
                type="text"
                value={tfAmountInput}
                onChange={(e) => setTfAmountInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Descrição da Infração *</label>
            <input
              required
              type="text"
              value={tfDesc}
              onChange={(e) => setTfDesc(e.target.value)}
              placeholder="Ex.: Excesso de velocidade até 20%"
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <label className="flex items-center gap-2 text-primary-theme cursor-pointer">
            <input
              type="checkbox"
              checked={tfPostFinance}
              onChange={(e) => setTfPostFinance(e.target.checked)}
              className="rounded"
            />
            Lançar multa no Financeiro (Contas a Pagar)
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFineModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Salvar Multa
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: Editar Código Motorista & CNH */}
      <Modal
        open={Boolean(editingDriver)}
        onClose={() => setEditingDriver(null)}
        title={`Motorista — ${editingDriver?.name || ''}`}
      >
        <form onSubmit={(e) => void handleSaveDriverCnh(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Código de Motorista (Portal)</label>
            <input
              type="text"
              value={dCode}
              onChange={(e) => setDCode(e.target.value.toUpperCase())}
              placeholder="MOT-01"
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme font-mono uppercase"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Categoria CNH</label>
              <input
                type="text"
                value={dCnhCat}
                onChange={(e) => setDCnhCat(e.target.value.toUpperCase())}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme uppercase"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Vencimento CNH</label>
              <input
                type="date"
                value={dCnhExp}
                onChange={(e) => setDCnhExp(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-primary-theme cursor-pointer">
            <input
              type="checkbox"
              checked={dCnhEar}
              onChange={(e) => setDCnhEar(e.target.checked)}
              className="rounded"
            />
            CNH com EAR (Exerce Atividade Remunerada)
          </label>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Venc. Curso Escolar</label>
              <input
                type="date"
                value={dSchoolCourse}
                onChange={(e) => setDSchoolCourse(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Venc. Curso Passageiros</label>
              <input
                type="date"
                value={dPassengerCourse}
                onChange={(e) => setDPassengerCourse(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingDriver(null)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Salvar
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: Respostas Detalhadas do Checklist */}
      <Modal
        open={Boolean(viewingChecklist)}
        onClose={() => setViewingChecklist(null)}
        title={`Respostas do Checklist — ${viewingChecklist?.plate || ''}`}
        maxWidthClass="max-w-4xl"
      >
        {viewingChecklist && (
          <div className="space-y-4 text-base">
            <div className="surface-elevated rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-primary-theme">
                  Motorista: {viewingChecklist.driverName}{' '}
                  {viewingChecklist.driverCode ? `(${viewingChecklist.driverCode})` : ''}
                </p>
                <p className="text-secondary-theme">
                  Data: {formatDateBR(viewingChecklist.createdAt)} • Hodômetro:{' '}
                  {viewingChecklist.odometerKm.toLocaleString('pt-BR')} km • Origem:{' '}
                  {viewingChecklist.source === 'portal' ? 'Portal sem login' : 'Interno'}
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-lg font-semibold ${
                  viewingChecklist.overallStatus === 'approved'
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : viewingChecklist.overallStatus === 'attention'
                      ? 'bg-amber-500/20 text-amber-400'
                      : 'bg-rose-500/20 text-rose-400'
                }`}
              >
                {viewingChecklist.overallStatus === 'approved'
                  ? 'Aprovado'
                  : viewingChecklist.overallStatus === 'attention'
                    ? 'Atenção'
                    : 'Bloqueado'}
              </span>
            </div>

            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {viewingChecklist.items.map((item) => (
                <div
                  key={item.key}
                  className="surface-elevated rounded-xl px-3.5 py-2.5 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-primary-theme font-medium">
                      {item.label}
                      <span className="text-muted-theme ml-1.5">({item.group})</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-lg font-semibold shrink-0 ${
                        item.status === 'ok'
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : item.status === 'attention'
                            ? 'bg-amber-500/20 text-amber-400'
                            : 'bg-rose-500/20 text-rose-400'
                      }`}
                    >
                      {item.status === 'ok'
                        ? 'OK'
                        : item.status === 'attention'
                          ? 'Atenção'
                          : 'Defeito'}
                    </span>
                  </div>
                  {item.notes && (
                    <p className="text-amber-300">Obs. motorista: {item.notes}</p>
                  )}
                </div>
              ))}
            </div>

            {viewingChecklist.notes && (
              <div className="surface-elevated rounded-xl p-3">
                <span className="font-semibold text-secondary-theme">Observação geral: </span>
                <span className="text-primary-theme">{viewingChecklist.notes}</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setViewingChecklist(null)}
                className="px-4 py-2 rounded-xl surface-elevated text-primary-theme font-semibold"
              >
                Fechar
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL: Manifesto de Passageiros & Embarque (Ida/Volta) */}
      <Modal
        open={Boolean(manifestRoute)}
        onClose={() => setManifestRouteId(null)}
        title={`Manifesto & Embarque — ${manifestRoute?.code || ''}`}
        maxWidthClass="max-w-4xl"
      >
        {manifestRoute && (() => {
          const v = vehicles.find((item) => item.id === manifestRoute.vehicleId);
          const list = manifestRoute.passengers || [];
          const paySummary = summarizeRoutePayments(list, transactions, today);
          return (
            <div className="space-y-4 text-base">
              <div className="surface-elevated rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-primary-theme">
                    {manifestRoute.origin} → {manifestRoute.destination}
                  </p>
                  <p className="text-secondary-theme">
                    Lotação: {list.length}
                    {v?.passengerCapacity ? ` / ${v.passengerCapacity} assentos` : ' passageiro(s)'}
                    {manifestRoute.monitorName && ` • Monitor: ${manifestRoute.monitorName}`}
                  </p>
                  <p className="text-emerald-400 font-semibold mt-0.5">
                    Arrecadado: {formatBRL(paySummary.totalPaidCents)} / Previsto:{' '}
                    {formatBRL(paySummary.totalExpectedCents)} ({paySummary.paidCount} pago(s),{' '}
                    {paySummary.pendingCount} pend., {paySummary.overdueCount} venc.)
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleGeneratePassengerCharges()}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
                  >
                    Gerar Cobranças no Financeiro
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrintRomaneio(manifestRoute)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 text-cyan-400 font-semibold"
                  >
                    <Printer className="w-4 h-4" />
                    Manifesto PDF
                  </button>
                </div>
              </div>

              <form onSubmit={(e) => void handleAddPassenger(e)} className="surface-elevated rounded-xl p-3 space-y-2.5">
                <p className="font-semibold text-primary-theme">Adicionar Passageiro / Criança</p>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    required
                    type="text"
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    placeholder="Nome completo *"
                    className="surface-card rounded-lg px-3 py-1.5 text-primary-theme"
                  />
                  <input
                    type="text"
                    value={pDoc}
                    onChange={(e) => setPDoc(e.target.value)}
                    placeholder="RG / CPF / Certidão"
                    className="surface-card rounded-lg px-3 py-1.5 text-primary-theme"
                  />
                  <input
                    type="text"
                    value={pSeat}
                    onChange={(e) => setPSeat(e.target.value)}
                    placeholder="Poltrona (ex: 04)"
                    className="surface-card rounded-lg px-3 py-1.5 text-primary-theme"
                  />
                  <input
                    type="text"
                    value={pFeeInput}
                    onChange={(e) => setPFeeInput(e.target.value)}
                    placeholder="Valor R$ (350,00)"
                    className="surface-card rounded-lg px-3 py-1.5 text-primary-theme"
                  />
                </div>
                <label className="flex items-center gap-2 text-primary-theme cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pIsMinor}
                    onChange={(e) => setPIsMinor(e.target.checked)}
                    className="rounded"
                  />
                  Menor de idade / Aluno (informar responsável)
                </label>
                {pIsMinor && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={pGuardianName}
                      onChange={(e) => setPGuardianName(e.target.value)}
                      placeholder="Nome do Responsável"
                      className="surface-card rounded-lg px-3 py-1.5 text-primary-theme"
                    />
                    <input
                      type="text"
                      value={pGuardianPhone}
                      onChange={(e) => setPGuardianPhone(e.target.value)}
                      placeholder="Telefone / WhatsApp Responsável"
                      className="surface-card rounded-lg px-3 py-1.5 text-primary-theme"
                    />
                  </div>
                )}
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold"
                >
                  + Adicionar na Lista
                </button>
              </form>

              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {list.length === 0 ? (
                  <p className="text-muted-theme">Nenhum passageiro adicionado ainda.</p>
                ) : (
                  list.map((p) => {
                    const payStatus = resolvePassengerPaymentStatus(p, transactions, today);
                    return (
                    <div
                      key={p.id}
                      className="surface-elevated rounded-xl p-3 flex flex-col gap-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          {p.seatNumber && (
                            <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-400 font-mono mr-2">
                              Poltrona {p.seatNumber}
                            </span>
                          )}
                          <span className="font-semibold text-primary-theme">{p.name}</span>
                          {p.document && (
                            <span className="text-muted-theme ml-2">({p.document})</span>
                          )}
                          {p.feeCents && p.feeCents > 0 && (
                            <span className="ml-2 font-semibold text-primary-theme">
                              • {formatBRL(p.feeCents)}
                            </span>
                          )}
                          <span
                            className={`ml-2 px-2 py-0.5 rounded-lg font-semibold ${
                              payStatus === 'paid'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : payStatus === 'overdue'
                                  ? 'bg-rose-500/20 text-rose-400'
                                  : 'bg-amber-500/20 text-amber-400'
                            }`}
                          >
                            {payStatus === 'paid'
                              ? 'Pago'
                              : payStatus === 'overdue'
                                ? 'Vencido'
                                : 'Pendente'}
                          </span>
                          {p.isMinor && (
                            <p className="text-amber-300 mt-0.5">
                              Menor • Resp.: {p.guardianName || '—'} ({p.guardianPhone || '—'})
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {payStatus !== 'paid' && (
                            <button
                              type="button"
                              onClick={() => void handleMarkPassengerPaid(p.id)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-semibold"
                            >
                              Dar Baixa Pago
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleRemovePassenger(p.id)}
                            className="text-rose-400 font-semibold"
                          >
                            Remover
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-3 text-base">
                        {(
                          [
                            ['boardedOutbound', 'Embarcou Ida'],
                            ['disembarkedOutbound', 'Desembarcou Ida'],
                            ['boardedReturn', 'Embarcou Volta'],
                            ['disembarkedReturn', 'Desembarcou Volta']
                          ] as const
                        ).map(([field, label]) => (
                          <label key={field} className="flex items-center gap-1.5 cursor-pointer text-secondary-theme">
                            <input
                              type="checkbox"
                              checked={Boolean(p[field])}
                              onChange={() => void togglePassengerFlag(p.id, field)}
                              className="rounded"
                            />
                            {label}
                          </label>
                        ))}
                      </div>
                    </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
