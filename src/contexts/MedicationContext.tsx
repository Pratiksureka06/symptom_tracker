import React, { createContext, useState, useContext, useEffect, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { api, errorMessage } from '../lib/api';

export interface Medication {
  id: string;
  name: string;
  dosage: string;
  frequency: string;
}

export interface MedicationLog {
  id: string;
  date: Date;
  medication: Medication;
  taken: boolean;
}

interface MedicationContextType {
  medications: Medication[];
  addMedication: (medication: Medication) => Promise<void>;
  removeMedication: (id: string) => Promise<void>;
  medicationLog: MedicationLog[];
  logMedication: (log: MedicationLog) => Promise<void>;
}

const MedicationContext = createContext<MedicationContextType>({
  medications: [],
  addMedication: async () => {},
  removeMedication: async () => {},
  medicationLog: [],
  logMedication: async () => {},
});

const reviveLog = (log: MedicationLog): MedicationLog => ({ ...log, date: new Date(log.date) });

/* Medicines and the dose log are stored in the signed-in person's account on
   the server. The server assigns every id and checks ownership, so a log can
   only ever point at one of the person's own medicines. */
export const MedicationProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const { addToast } = useToast();
  const [medications, setMedications] = useState<Medication[]>([]);
  const [medicationLog, setMedicationLog] = useState<MedicationLog[]>([]);

  useEffect(() => {
    let live = true;
    setMedications([]);
    setMedicationLog([]);
    if (!currentUser) return;
    Promise.all([
      api<Medication[]>('/api/medications'),
      api<MedicationLog[]>('/api/medication-logs'),
    ])
      .then(([meds, logs]) => {
        if (!live) return;
        setMedications(meds);
        setMedicationLog(logs.map(reviveLog));
      })
      .catch((err) => console.error('Could not load medicines:', err));
    return () => {
      live = false;
    };
  }, [currentUser?.id]);

  const addMedication = async (medication: Medication) => {
    try {
      const saved = await api<Medication>('/api/medications', {
        method: 'POST',
        body: { name: medication.name, dosage: medication.dosage, frequency: medication.frequency },
      });
      setMedications((prev) => [...prev, saved]);
    } catch (err) {
      addToast('error', errorMessage(err, 'Could not save that medicine.'));
    }
  };

  const removeMedication = async (id: string) => {
    try {
      await api(`/api/medications/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setMedications((prev) => prev.filter((med) => med.id !== id));
    } catch (err) {
      addToast('error', errorMessage(err, 'Could not remove that medicine.'));
    }
  };

  const logMedication = async (log: MedicationLog) => {
    try {
      const saved = await api<MedicationLog>('/api/medication-logs', {
        method: 'POST',
        body: { medicationId: log.medication.id, taken: log.taken },
      });
      setMedicationLog((prev) => [reviveLog(saved), ...prev]);
    } catch (err) {
      addToast('error', errorMessage(err, 'Could not log that dose.'));
    }
  };

  return (
    <MedicationContext.Provider value={{ medications, addMedication, removeMedication, medicationLog, logMedication }}>
      {children}
    </MedicationContext.Provider>
  );
};

export const useMedication = () => useContext(MedicationContext);
