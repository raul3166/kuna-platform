<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { api } from '../services/api';
import { useAuthStore } from '../stores/auth';
import AppLayout from '../components/AppLayout.vue';

const authStore = useAuthStore();
const schedules = ref<any[]>([]);
const instructors = ref<any[]>([]);
const loading = ref(false);
const showModal = ref(false);
const editingId = ref<string | null>(null);
const activeDayFilter = ref<number | 'ALL'>('ALL');

// Estado para el Modal de Asistentes
const showAttendeesModal = ref(false);
const selectedSchedule = ref<any>(null);
const attendeesList = ref<any[]>([]);
const loadingAttendees = ref(false);
const selectedDate = ref(new Date().toISOString().split('T')[0]);

const initialForm = {
  className: '',
  instructorId: '',
  instructorName: '',
  dayOfWeek: 1, // 1: Lunes, ..., 0: Domingo
  startTime: '09:00',
  endTime: '10:00',
  capacity: 15,
  notes: '',
  isActive: true,
  isSpecialEvent: false,
  specificDate: '',
  validFrom: '',
  validUntil: '',
  pausedFrom: '',
  pausedUntil: '',
  excludedDatesList: [] as string[],
  deductFromTiquetera: true,
  specialPrice: 0,
};

const form = ref({ ...initialForm, excludedDatesList: [] as string[] });
const newExcludedDate = ref('');
const togglingId = ref<string | null>(null);

const addExcludedDate = () => {
  const d = newExcludedDate.value.trim();
  if (!d) return;
  if (!form.value.excludedDatesList.includes(d)) {
    form.value.excludedDatesList.push(d);
    form.value.excludedDatesList.sort();
  }
  newExcludedDate.value = '';
};

const removeExcludedDate = (d: string) => {
  form.value.excludedDatesList = form.value.excludedDatesList.filter((x) => x !== d);
};

const toggleScheduleActive = async (sch: any) => {
  togglingId.value = sch.id;
  try {
    const nextState = sch.isActive === false ? true : false;
    await api.patch(`/studio-schedules/${sch.id}`, { isActive: nextState });
    sch.isActive = nextState;
  } catch (error) {
    console.error('Error al cambiar estado del horario:', error);
  } finally {
    togglingId.value = null;
  }
};

const formatPrice = (val: number | string) => {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(Number(val) || 0);
};

const onSpecificDateChange = () => {
  if (form.value.specificDate) {
    const [y, m, d] = form.value.specificDate.split('-').map(Number);
    if (y && m && d) {
      form.value.dayOfWeek = new Date(y, m - 1, d).getDay();
    }
  }
};

const daysOfWeek = [
  { id: 1, name: 'Lunes' },
  { id: 2, name: 'Martes' },
  { id: 3, name: 'Miércoles' },
  { id: 4, name: 'Jueves' },
  { id: 5, name: 'Viernes' },
  { id: 6, name: 'Sábado' },
  { id: 0, name: 'Domingo' }
];

const getInstructorFullName = (inst: any) => {
  if (!inst) return '';
  return [inst.firstName, inst.lastName].filter(Boolean).join(' ').trim();
};

const fetchInstructors = async () => {
  try {
    const orgId = authStore.currentOrganization?.id || authStore.user?.organizationId;
    if (!orgId) return;

    const branchId = authStore.currentBranch?.id;
    const { data } = await api.get('/instructors', {
      params: {
        organizationId: orgId,
        businessType: 'STUDIO',
        ...(branchId ? { branchId } : {}),
      },
    });
    instructors.value = Array.isArray(data) ? data : (data.items || data.data || []);
  } catch (error) {
    console.error('Error al cargar la lista de instructores:', error);
  }
};

const fetchSchedules = async () => {
  loading.value = true;
  try {
    const orgId = authStore.currentOrganization?.id || authStore.user?.organizationId;
    if (!orgId) return;

    const branchId = authStore.currentBranch?.id;

    const { data } = await api.get('/studio-schedules', {
      params: {
        organizationId: orgId,
        ...(branchId ? { branchId } : {})
      }
    });

    schedules.value = Array.isArray(data) ? data : (data.items || data.data || []);
  } catch (error) {
    console.error('Error al cargar la parrilla de horarios:', error);
  } finally {
    loading.value = false;
  }
};

const openModal = (scheduleToEdit: any = null) => {
  if (scheduleToEdit) {
    editingId.value = scheduleToEdit.id;
    let matchedInstructorId = scheduleToEdit.instructorId || scheduleToEdit.instructor?.id || '';
    if (!matchedInstructorId && scheduleToEdit.instructorName) {
      const found = instructors.value.find(
        (inst) => getInstructorFullName(inst).toLowerCase() === String(scheduleToEdit.instructorName).trim().toLowerCase()
      );
      if (found) matchedInstructorId = found.id;
    }

    const parsedExcluded = String(scheduleToEdit.excludedDates || '')
      .split(',')
      .map((d) => d.trim())
      .filter(Boolean);

    form.value = {
      className: scheduleToEdit.className,
      instructorId: matchedInstructorId,
      instructorName: scheduleToEdit.instructorName || '',
      dayOfWeek: scheduleToEdit.dayOfWeek,
      startTime: scheduleToEdit.startTime,
      endTime: scheduleToEdit.endTime,
      capacity: scheduleToEdit.capacity,
      notes: scheduleToEdit.notes || '',
      isActive: scheduleToEdit.isActive !== false,
      isSpecialEvent: Boolean(scheduleToEdit.isSpecialEvent),
      specificDate: scheduleToEdit.specificDate || '',
      validFrom: scheduleToEdit.validFrom || '',
      validUntil: scheduleToEdit.validUntil || '',
      pausedFrom: scheduleToEdit.pausedFrom || '',
      pausedUntil: scheduleToEdit.pausedUntil || '',
      excludedDatesList: parsedExcluded,
      deductFromTiquetera: scheduleToEdit.deductFromTiquetera !== false,
      specialPrice: Number(scheduleToEdit.specialPrice || 0),
    };
  } else {
    editingId.value = null;
    form.value = { ...initialForm, excludedDatesList: [] };
  }
  newExcludedDate.value = '';
  showModal.value = true;
};

const saveSchedule = async () => {
  try {
    const orgId = authStore.currentOrganization?.id || authStore.user?.organizationId;
    const branchId = authStore.currentBranch?.id;

    const selectedInst = instructors.value.find((i) => i.id === form.value.instructorId);
    const resolvedInstructorName = selectedInst
      ? getInstructorFullName(selectedInst)
      : '';

    const payload: Record<string, any> = {
      className: form.value.className,
      dayOfWeek: form.value.dayOfWeek,
      startTime: form.value.startTime,
      endTime: form.value.endTime,
      capacity: form.value.capacity,
      notes: form.value.notes,
      isActive: Boolean(form.value.isActive),
      instructorId: form.value.instructorId || undefined,
      instructorName: resolvedInstructorName || undefined,
      isSpecialEvent: Boolean(form.value.isSpecialEvent || form.value.specificDate),
      specificDate: form.value.specificDate ? form.value.specificDate : null,
      validFrom: form.value.validFrom ? form.value.validFrom : null,
      validUntil: form.value.validUntil ? form.value.validUntil : null,
      pausedFrom: form.value.pausedFrom ? form.value.pausedFrom : null,
      pausedUntil: form.value.pausedUntil ? form.value.pausedUntil : null,
      excludedDates:
        form.value.excludedDatesList.length > 0
          ? form.value.excludedDatesList.join(',')
          : null,
      deductFromTiquetera: Boolean(form.value.deductFromTiquetera),
      specialPrice: !form.value.deductFromTiquetera ? Number(form.value.specialPrice || 0) : null,
      organizationId: orgId,
    };

    if (branchId) {
      payload.branchId = branchId;
    }

    if (editingId.value) {
      await api.patch(`/studio-schedules/${editingId.value}`, payload);
    } else {
      await api.post('/studio-schedules', payload);
    }

    showModal.value = false;
    fetchSchedules();
  } catch (error) {
    console.error('Error al guardar el horario:', error);
  }
};

const deleteSchedule = async (id: string) => {
  if (confirm('¿Deseas eliminar este horario programado?')) {
    try {
      await api.delete(`/studio-schedules/${id}`);
      fetchSchedules();
    } catch (error) {
      console.error('Error al eliminar el horario:', error);
    }
  }
};

// --- Gestión de Asistentes ---
const openAttendeesModal = async (schedule: any) => {
  selectedSchedule.value = schedule;
  showAttendeesModal.value = true;
  await loadAttendees();
};

const loadAttendees = async () => {
  if (!selectedSchedule.value) return;
  loadingAttendees.value = true;
  try {
    const orgId = authStore.currentOrganization?.id || authStore.user?.organizationId;
    const branchId = authStore.currentBranch?.id;

    const { data } = await api.get('/studio-attendances', {
      params: {
        organizationId: orgId,
        ...(branchId ? { branchId } : {}),
        studioScheduleId: selectedSchedule.value.id,
        date: selectedDate.value,
      },
    });

    attendeesList.value = Array.isArray(data) ? data : (data.items || data.data || []);
  } catch (error) {
    console.error('Error al obtener la lista de asistentes:', error);
  } finally {
    loadingAttendees.value = false;
  }
};

const filteredSchedules = computed(() => {
  if (activeDayFilter.value === 'ALL') return schedules.value;
  return schedules.value.filter(s => s.dayOfWeek === activeDayFilter.value);
});

const getDayName = (dayNumber: number) => {
  return daysOfWeek.find(d => d.id === dayNumber)?.name || '-';
};

const getInstructorName = (schedule: any) => {
  const inst = schedule.effectiveInstructor || schedule.instructor;
  if (inst) {
    return [inst.firstName, inst.lastName]
      .filter(Boolean)
      .join(' ');
  }
  if (schedule.instructorName) {
    return schedule.instructorName;
  }
  return 'Por asignar';
};

onMounted(() => {
  fetchSchedules();
  fetchInstructors();
});
</script>

<template>
  <AppLayout>
    <div class="space-y-6">
      <!-- Encabezado -->
      <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-xl shadow-sm border border-slate-100">
        <div>
          <h1 class="text-2xl font-black text-slate-900 tracking-tight">Parrilla de Horarios</h1>
          <p class="text-sm text-slate-500 mt-1">Configura las clases recurrentes para habilitar reservas futuras.</p>
        </div>
        <button
          @click="openModal()"
          class="inline-flex items-center justify-center bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2.5 rounded-xl shadow-sm transition-all text-sm gap-2"
        >
          <span>⏰</span> Crear Horario
        </button>
      </div>

      <!-- Filtro por Día -->
      <div class="flex gap-2 overflow-x-auto pb-2">
        <button
          @click="activeDayFilter = 'ALL'"
          :class="activeDayFilter === 'ALL' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'"
          class="px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap"
        >
          Todos los días
        </button>
        <button
          v-for="day in daysOfWeek"
          :key="day.id"
          @click="activeDayFilter = day.id"
          :class="activeDayFilter === day.id ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'"
          class="px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap"
        >
          {{ day.name }}
        </button>
      </div>

      <!-- Cuadrícula de Clases -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div
          v-for="sch in filteredSchedules"
          :key="sch.id"
          @click="openModal(sch)"
          :class="sch.isActive === false ? 'opacity-65 bg-slate-50 border-slate-200' : 'bg-white border-slate-100 hover:border-blue-300'"
          class="p-5 rounded-2xl shadow-sm border space-y-3 relative transition-all cursor-pointer group"
        >
          <div class="flex justify-between items-start gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-2.5 py-1 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-lg border border-emerald-200">
                🗓️ {{ getDayName(sch.dayOfWeek) }}
              </span>
              <span
                v-if="sch.isActive === false"
                class="px-2.5 py-1 bg-rose-50 text-rose-700 text-xs font-bold rounded-lg border border-rose-200"
              >
                ⏸️ Pausada por Temporada
              </span>
              <span
                v-if="sch.specificDate"
                class="px-2.5 py-1 bg-amber-50 text-amber-800 text-xs font-bold rounded-lg border border-amber-200"
              >
                🎯 Solo fecha: {{ sch.specificDate }}
              </span>
              <span
                v-else-if="sch.isSpecialEvent"
                class="px-2.5 py-1 bg-amber-50 text-amber-800 text-xs font-bold rounded-lg border border-amber-200"
              >
                ✨ Evento Especial
              </span>
              <span
                v-if="sch.validFrom || sch.validUntil"
                class="px-2.5 py-1 bg-sky-50 text-sky-800 text-xs font-bold rounded-lg border border-sky-200"
              >
                🎄 Temporada: {{ sch.validFrom || '...' }} → {{ sch.validUntil || '...' }}
              </span>
              <span
                v-if="sch.pausedFrom || sch.pausedUntil"
                class="px-2.5 py-1 bg-indigo-50 text-indigo-800 text-xs font-bold rounded-lg border border-indigo-200"
              >
                🏖️ Pausa Vacaciones: {{ sch.pausedFrom || '...' }} → {{ sch.pausedUntil || '...' }}
              </span>
              <span
                v-if="sch.excludedDates"
                class="px-2.5 py-1 bg-orange-50 text-orange-800 text-xs font-bold rounded-lg border border-orange-200"
              >
                🚫 {{ String(sch.excludedDates).split(',').filter(Boolean).length }} festivo(s) sin clase
              </span>
              <span
                v-if="sch.deductFromTiquetera === false"
                class="px-2.5 py-1 bg-purple-50 text-purple-800 text-xs font-bold rounded-lg border border-purple-200"
              >
                💵 Pago Aparte{{ Number(sch.specialPrice) > 0 ? `: ${formatPrice(sch.specialPrice)}` : '' }}
              </span>
              <span
                v-else-if="sch.isSpecialEvent"
                class="px-2.5 py-1 bg-blue-50 text-blue-700 text-xs font-bold rounded-lg border border-blue-200"
              >
                🎟️ Descuenta Tiquetera
              </span>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                :disabled="togglingId === sch.id"
                @click.stop="toggleScheduleActive(sch)"
                :class="sch.isActive === false ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'"
                class="text-[11px] font-bold px-2 py-1 rounded-lg border transition-colors cursor-pointer"
                :title="sch.isActive === false ? 'Reactivar clase en la parrilla' : 'Pausar clase temporalmente sin eliminarla'"
              >
                {{ sch.isActive === false ? '▶️ Activar' : '⏸️ Pausar' }}
              </button>
              <button
                type="button"
                @click.stop="deleteSchedule(sch.id)"
                class="text-slate-400 hover:text-rose-600 text-sm p-1 rounded-lg hover:bg-rose-50 transition-colors"
              >
                🗑️
              </button>
            </div>
          </div>

          <div>
            <h3 class="text-lg font-black text-slate-900 group-hover:text-blue-600 transition-colors">{{ sch.className }}</h3>
            <p class="text-xs text-slate-500 font-medium">Instructor: {{ getInstructorName(sch) }}</p>
          </div>

          <div class="flex items-center gap-4 text-xs font-semibold text-slate-700 bg-slate-50 p-2.5 rounded-xl">
            <span class="inline-flex items-center gap-1">
              🕒 {{ sch.startTime }} - {{ sch.endTime }}
            </span>
            <span class="inline-flex items-center gap-1 text-purple-700">
              👥 {{ sch.capacity || 15 }} cupos
            </span>
          </div>

          <!-- Pie de tarjeta: Notas y Botón para ver Asistentes -->
          <div class="flex justify-between items-center pt-2 border-t border-slate-100 mt-2">
            <p v-if="sch.notes" class="text-xs text-slate-400 italic truncate max-w-[140px]">
              * {{ sch.notes }}
            </p>
            <span v-else></span>

            <button
              @click.stop="openAttendeesModal(sch)"
              class="text-xs font-bold text-blue-600 hover:bg-blue-50 px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1 border border-blue-100"
            >
              👥 Ver Asistentes
            </button>
          </div>
        </div>
      </div>

      <div v-if="filteredSchedules.length === 0 && !loading" class="bg-white p-12 rounded-2xl border border-slate-100 text-center text-slate-400">
        <span class="text-4xl block mb-2">🧘‍♀️</span>
        <p class="text-sm font-medium">No hay horarios programados para esta selección.</p>
      </div>

      <!-- Modal Crear / Editar Horario -->
      <div v-if="showModal" class="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
        <div class="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[92vh] overflow-y-auto border border-slate-100">
          <div class="flex justify-between items-center px-6 py-4 border-b border-slate-100 bg-slate-50/50 sticky top-0 z-10">
            <h3 class="text-lg font-bold text-slate-900">
              {{ editingId ? 'Editar Horario' : 'Nuevo Horario de Clase' }}
            </h3>
            <button type="button" @click="showModal = false" class="text-slate-400 hover:text-slate-600">✕</button>
          </div>

          <form @submit.prevent="saveSchedule" class="p-6 space-y-4">
            <div>
              <label class="block text-xs font-bold uppercase text-slate-500 mb-1">Nombre de la Clase</label>
              <input v-model="form.className" placeholder="Ej: Hatha Yoga / Vinyasa" required class="w-full rounded-xl border border-slate-200 px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" />
            </div>

            <div>
              <label class="block text-xs font-bold uppercase text-slate-500 mb-1">Día de la Semana</label>
              <select v-model.number="form.dayOfWeek" required class="w-full rounded-xl border border-slate-200 px-4 py-2 text-sm bg-white">
                <option v-for="d in daysOfWeek" :key="d.id" :value="d.id">{{ d.name }}</option>
              </select>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold uppercase text-slate-500 mb-1">Hora Inicio</label>
                <input v-model="form.startTime" type="time" required class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block text-xs font-bold uppercase text-slate-500 mb-1">Hora Fin</label>
                <input v-model="form.endTime" type="time" required class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold uppercase text-slate-500 mb-1">Instructor</label>
                <select
                  v-model="form.instructorId"
                  class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="">-- Sin asignar / Por definir --</option>
                  <option
                    v-for="inst in instructors.filter((i) => i.isActive !== false)"
                    :key="inst.id"
                    :value="inst.id"
                  >
                    {{ getInstructorFullName(inst) }}{{ inst.specialty ? ` (${inst.specialty})` : '' }}
                  </option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-bold uppercase text-slate-500 mb-1">Cupo Máximo</label>
                <input v-model.number="form.capacity" type="number" min="1" required class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-bold uppercase text-slate-500 mb-1">Notas / Reglas (Opcional)</label>
              <input v-model="form.notes" placeholder="Ej: Llegada máxima 7:00 am" class="w-full rounded-xl border border-slate-200 px-4 py-2 text-sm" />
            </div>

            <!-- Vigencia por Temporada, Fecha Única (Festivo) y Días Excluidos -->
            <div class="rounded-xl border border-sky-200 bg-sky-50/40 p-3.5 space-y-3">
              <div class="flex items-center justify-between">
                <span class="text-xs font-black text-sky-950">
                  🎄 Temporada, Festivos y Vigencia de la Clase
                </span>
                <label class="inline-flex items-center gap-1.5 cursor-pointer text-xs font-bold text-slate-700">
                  <input
                    v-model="form.isActive"
                    type="checkbox"
                    class="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>{{ form.isActive ? '▶️ Clase Activa' : '⏸️ Pausada' }}</span>
                </label>
              </div>

              <!-- Opción A: Rango de temporada (ej. Navidad 15 Dic al 10 Ene) -->
              <div class="grid grid-cols-2 gap-2.5">
                <div>
                  <label class="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Vigente Desde (Opcional)
                  </label>
                  <input
                    v-model="form.validFrom"
                    type="date"
                    class="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label class="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Vigente Hasta (Opcional)
                  </label>
                  <input
                    v-model="form.validUntil"
                    type="date"
                    class="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
              <p class="text-[11px] text-slate-500">
                Úsalo para clases de <strong>temporada navideña / vacaciones</strong> que solo se dictan durante un periodo y luego desaparecen solas.
              </p>

              <!-- Opción A2: Pausa programada por vacaciones en una clase normal (se reactiva sola después) -->
              <div class="pt-2 border-t border-sky-200/60 space-y-1.5">
                <span class="block text-[11px] font-bold uppercase text-indigo-900">
                  🏖️ Pausar por Vacaciones / Temporada (Para clases normales que luego regresan)
                </span>
                <div class="grid grid-cols-2 gap-2.5">
                  <div>
                    <label class="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                      Pausada Desde
                    </label>
                    <input
                      v-model="form.pausedFrom"
                      type="date"
                      class="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label class="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                      Pausada Hasta (Regresa después)
                    </label>
                    <input
                      v-model="form.pausedUntil"
                      type="date"
                      class="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <p class="text-[11px] text-slate-500">
                  Durante estas fechas la clase normal no aparecerá para reservar y <strong>al día siguiente de "Pausada Hasta" se reactivará sola automáticamente</strong>.
                </p>
              </div>

              <!-- Opción B: Clase de un solo día (ej. Clase especial de Lunes Festivo) -->
              <div class="pt-2 border-t border-sky-200/60">
                <label class="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  🎯 ¿Es una clase única para un solo día o Festivo? (Fecha única opcional)
                </label>
                <div class="flex items-center gap-2">
                  <input
                    v-model="form.specificDate"
                    type="date"
                    @change="onSpecificDateChange"
                    class="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    v-if="form.specificDate"
                    type="button"
                    @click="form.specificDate = ''"
                    class="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-rose-600 hover:bg-rose-50"
                  >
                    Limpiar
                  </button>
                </div>
                <p class="text-[11px] text-slate-500 mt-0.5">
                  Si eliges una fecha aquí, esta clase <strong>solo aparecerá ese día puntual</strong> (ideal para una clase especial en un festivo).
                </p>
              </div>

              <!-- Opción C: Festivos o fechas puntuales en los que NO se dicta esta clase recurrente -->
              <div v-if="!form.specificDate" class="pt-2 border-t border-sky-200/60 space-y-2">
                <label class="block text-[11px] font-bold uppercase text-slate-600">
                  🚫 Festivos o días puntuales SIN clase (Ocultar solo esos días)
                </label>
                <div class="flex items-center gap-2">
                  <input
                    v-model="newExcludedDate"
                    type="date"
                    class="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    @click="addExcludedDate"
                    class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer"
                  >
                    + Agregar Festivo
                  </button>
                </div>
                <div v-if="form.excludedDatesList.length > 0" class="flex flex-wrap gap-1.5 pt-1">
                  <span
                    v-for="d in form.excludedDatesList"
                    :key="d"
                    class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-100 text-orange-900 border border-orange-200 text-xs font-bold"
                  >
                    <span>🚫 {{ d }}</span>
                    <button
                      type="button"
                      @click="removeExcludedDate(d)"
                      class="text-orange-700 hover:text-rose-700 font-black"
                    >
                      ✕
                    </button>
                  </span>
                </div>
              </div>
            </div>

            <!-- Configuración de Clase / Evento Especial y Modalidad de Cobro -->
            <div class="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-3">
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  v-model="form.isSpecialEvent"
                  type="checkbox"
                  class="h-4 w-4 rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                />
                <span class="text-xs font-black text-amber-900">
                  ✨ Destacar con insignia de Clase Especial / Workshop / Evento
                </span>
              </label>

              <fieldset class="space-y-1.5 pt-1 border-t border-amber-200/60">
                <legend class="text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Modalidad de Acceso / Tiquetera
                </legend>
                <label class="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    v-model="form.deductFromTiquetera"
                    type="radio"
                    :value="true"
                    name="deductMode"
                    class="text-blue-600 focus:ring-blue-500"
                  />
                  <span>🎟️ Incluida en Tiquetera (Descuenta 1 clase al tomar asistencia)</span>
                </label>
                <label class="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    v-model="form.deductFromTiquetera"
                    type="radio"
                    :value="false"
                    name="deductMode"
                    class="text-purple-600 focus:ring-purple-500"
                  />
                  <span>💵 Pago Aparte / Evento Externo (NO descuenta de la tiquetera)</span>
                </label>
              </fieldset>

              <div v-if="!form.deductFromTiquetera">
                <label class="block text-[11px] font-bold uppercase text-purple-800 mb-1">
                  Valor de la Clase / Evento Especial (COP)
                </label>
                <input
                  v-model.number="form.specialPrice"
                  type="number"
                  min="0"
                  step="1000"
                  placeholder="Ej: 65000"
                  class="w-full rounded-xl border border-purple-200 bg-white px-3 py-1.5 text-sm font-bold text-purple-900"
                />
              </div>
            </div>

            <div class="flex justify-end space-x-3 pt-4 border-t border-slate-100">
              <button type="button" @click="showModal = false" class="px-4 py-2 rounded-xl border text-slate-600 text-sm font-semibold">Cancelar</button>
              <button type="submit" class="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold">
                {{ editingId ? 'Actualizar' : 'Guardar Clase' }}
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- Modal Ver Asistentes -->
      <div v-if="showAttendeesModal" class="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
        <div class="bg-white rounded-2xl shadow-xl max-w-lg w-full overflow-hidden border border-slate-100">
          <div class="flex justify-between items-center px-6 py-4 border-b border-slate-100 bg-slate-50/50">
            <div>
              <h3 class="text-lg font-bold text-slate-900">
                Asistentes: {{ selectedSchedule?.className }}
              </h3>
              <p class="text-xs text-slate-500">
                {{ getDayName(selectedSchedule?.dayOfWeek) }} | {{ selectedSchedule?.startTime }} - {{ selectedSchedule?.endTime }}
              </p>
            </div>
            <button @click="showAttendeesModal = false" class="text-slate-400 hover:text-slate-600 font-bold">✕</button>
          </div>

          <div class="p-6 space-y-4">
            <!-- Filtro de Fecha -->
            <div class="flex items-center justify-between gap-2 bg-slate-50 p-3 rounded-xl border border-slate-100">
              <label class="text-xs font-bold uppercase text-slate-500">Fecha del Check-In:</label>
              <input
                v-model="selectedDate"
                type="date"
                @change="loadAttendees"
                class="rounded-lg border border-slate-200 px-3 py-1 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <!-- Lista de Asistentes -->
            <div v-if="loadingAttendees" class="py-8 text-center text-slate-400 text-sm">
              Cargando asistentes...
            </div>

            <div v-else-if="attendeesList.length === 0" class="py-8 text-center text-slate-400">
              <span class="text-3xl block mb-1">📋</span>
              <p class="text-xs font-medium">No hay registrados para esta fecha.</p>
            </div>

            <div v-else class="max-h-64 overflow-y-auto space-y-2 pr-1">
              <div
                v-for="att in attendeesList"
                :key="att.id"
                class="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100"
              >
                <div class="space-y-0.5">
                  <p class="text-sm font-bold text-slate-800">
                    {{ att.customer?.firstName }} {{ att.customer?.lastName || '' }}
                  </p>
                  <p class="text-xs text-slate-500">
                    Doc: {{ att.customer?.identificationNumber || 'N/A' }} • {{ att.subscription?.plan?.name || 'Pase directo' }}
                  </p>
                </div>
                <div class="text-right">
                  <span
                    :class="att.status === 'ALLOWED' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'"
                    class="inline-block text-[10px] font-black px-2 py-0.5 rounded-full uppercase"
                  >
                    {{ att.status === 'ALLOWED' ? 'Permitido' : 'Denegado' }}
                  </span>
                  <p class="text-[11px] font-mono text-slate-400 mt-0.5">
                    {{ new Date(att.checkInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div class="flex justify-between items-center px-6 py-3 bg-slate-50 border-t border-slate-100">
            <span class="text-xs font-semibold text-slate-500">
              Total: {{ attendeesList.length }} / {{ selectedSchedule?.capacity || 15 }} cupos
            </span>
            <button @click="showAttendeesModal = false" class="px-4 py-2 rounded-xl bg-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-300 transition-colors">
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
