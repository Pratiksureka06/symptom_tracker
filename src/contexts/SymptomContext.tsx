import React, { createContext, useState, useContext, useEffect, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { api } from '../lib/api';

// Types for our symptoms and conditions
export interface Symptom {
  id: string;
  name: string;
  bodyArea: string;
  severity?: 'mild' | 'moderate' | 'severe';
  duration?: string;
  notes?: string;
}

export interface Condition {
  id: string;
  name: string;
  probability: number;
  description: string;
  nextSteps: string[];
  urgency: 'low' | 'medium' | 'high' | 'emergency';
  rank?: number;
  tier?: string;
  category?: string;
  specialist?: string;
}

export interface TriageCategory {
  id: string;
  name: string;
  specialist: string;
  probability: number;
  percentage: number;
}

export interface TriageResult {
  primaryCategory: string;
  primaryCategoryId?: string;
  categoryConfidence: number;
  categoryConfidencePercent: number;
  topCategories: TriageCategory[];
  recommendedSpecialist: string;
}

export interface DifferentialDiagnosisResult {
  top1: Condition | null;
  top3: Condition[];
  top5: Condition[];
  cumulativeProbabilityTop3: number;
  top3CoveragePercent: number;
  totalEvaluatedDiseases: number;
}

export interface SymptomCheck {
  id: string;
  date: Date;
  symptoms: Symptom[];
  conditions: Condition[];
  triggers?: string[];
  triage?: TriageResult;
  differentialDiagnosis?: DifferentialDiagnosisResult;
  engine?: 'gemini' | 'ml';
}

interface AnalyzeResponse {
  conditions?: Condition[];
  triage?: TriageResult;
  differentialDiagnosis?: DifferentialDiagnosisResult;
  engine?: 'gemini' | 'ml';
  fallbackReason?: string;
  /** Present when signed in: the check as saved to the account. */
  check?: SymptomCheck;
}

const reviveCheck = (check: SymptomCheck): SymptomCheck => ({ ...check, date: new Date(check.date) });

interface SymptomContextType {
  selectedSymptoms: Symptom[];
  addSymptom: (symptom: Symptom) => void;
  removeSymptom: (id: string) => void;
  updateSymptom: (id: string, updates: Partial<Symptom>) => void;
  clearSymptoms: () => void;
  /** acceptTerms: the person ticked the notice above the analyse button. */
  analyzeSymptoms: (triggers?: string[], acceptTerms?: boolean) => Promise<Condition[]>;
  conditions: Condition[];
  /** Which backend engine produced the current results. */
  engine: 'gemini' | 'ml' | null;
  /** Set when Gemini was asked for but the local model answered instead. */
  fallbackReason: string | null;
  triage?: TriageResult | null;
  differentialDiagnosis?: DifferentialDiagnosisResult | null;
  history: SymptomCheck[];
  addToHistory: (check: SymptomCheck) => void;
  clearHistory: () => Promise<void>;
  removeFromHistory: (id: string) => Promise<void>;
}

/* History lives in the signed-in person's account on the server, so it
   follows them to any device and nobody else on a shared computer can read
   it. Checks run without an account are kept in memory for this visit only. */

// Create context
const SymptomContext = createContext<SymptomContextType>({
  selectedSymptoms: [],
  addSymptom: () => {},
  removeSymptom: () => {},
  updateSymptom: () => {},
  clearSymptoms: () => {},
  analyzeSymptoms: async () => [],
  conditions: [],
  engine: null,
  fallbackReason: null,
  triage: null,
  differentialDiagnosis: null,
  history: [],
  addToHistory: () => {},
  clearHistory: async () => {},
  removeFromHistory: async () => {},
});

// Provider component
export const SymptomProvider: React.FC<{children: ReactNode}> = ({ children }) => {
  const [selectedSymptoms, setSelectedSymptoms] = useState<Symptom[]>([]);
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [engine, setEngine] = useState<'gemini' | 'ml' | null>(null);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [triage, setTriage] = useState<TriageResult | null>(null);
  const [differentialDiagnosis, setDifferentialDiagnosis] = useState<DifferentialDiagnosisResult | null>(null);
  const { currentUser, markTermsAccepted } = useAuth();
  const [history, setHistory] = useState<SymptomCheck[]>([]);

  // Load this person's history whenever who is signed in changes.
  useEffect(() => {
    let live = true;
    setHistory([]);
    if (!currentUser) return;
    api<SymptomCheck[]>('/api/history')
      .then((list) => {
        if (live) setHistory(list.map(reviveCheck));
      })
      .catch((err) => console.error('Could not load history:', err));
    return () => {
      live = false;
    };
  }, [currentUser?.id]);

  const addSymptom = (symptom: Symptom) => {
    setSelectedSymptoms(prev => [...prev, symptom]);
  };

  const removeSymptom = (id: string) => {
    setSelectedSymptoms(prev => prev.filter(symptom => symptom.id !== id));
  };

  const updateSymptom = (id: string, updates: Partial<Symptom>) => {
    setSelectedSymptoms(prev => 
      prev.map(symptom => 
        symptom.id === id ? { ...symptom, ...updates } : symptom
      )
    );
  };

  const clearSymptoms = () => {
    setSelectedSymptoms([]);
    setConditions([]);
    setTriage(null);
    setEngine(null);
    setFallbackReason(null);
    setDifferentialDiagnosis(null);
  };

  const analyzeSymptoms = async (triggers?: string[], acceptTerms?: boolean): Promise<Condition[]> => {
    const symptomNames = selectedSymptoms.map(s => s.name);

    /* Severity, duration, per-symptom notes and the environmental factors the
       person picked. The server forwards these to Gemini only; the local ML
       model is unchanged and still scores on symptom names alone. */
    const details = selectedSymptoms.map(s => ({
      name: s.name,
      bodyArea: s.bodyArea,
      severity: s.severity,
      duration: s.duration,
      notes: s.notes,
    }));
    const data = await api<AnalyzeResponse>('/api/analyze', {
      method: 'POST',
      body: { symptoms: symptomNames, details, triggers, acceptTerms: acceptTerms === true },
    });
    // The server recorded the acceptance on the account.
    if (acceptTerms && currentUser) markTermsAccepted();
    const conditionList: Condition[] = data.conditions || [];
    const triageData: TriageResult | null = data.triage || null;
    const diffData: DifferentialDiagnosisResult | null = data.differentialDiagnosis || null;
    
    setEngine(data.engine ?? null);
    setFallbackReason(data.fallbackReason ?? null);
    setConditions(conditionList);
    setTriage(triageData);
    setDifferentialDiagnosis(diffData);
    
    // Signed in: the server saved the check and returns it. Otherwise keep
    // it for this visit only.
    if (data.check) {
      setHistory(prev => [reviveCheck(data.check as SymptomCheck), ...prev]);
    } else if (selectedSymptoms.length > 0) {
      setHistory(prev => [{
        id: `local-${Date.now()}`,
        date: new Date(),
        symptoms: [...selectedSymptoms],
        conditions: conditionList,
        triggers: triggers,
        triage: triageData || undefined,
        differentialDiagnosis: diffData || undefined,
      }, ...prev]);
    }

    return conditionList;
  };

  const addToHistory = (check: SymptomCheck) => {
    setHistory(prev => [check, ...prev]);
  };

  const clearHistory = async () => {
    if (currentUser) await api('/api/history', { method: 'DELETE' });
    setHistory([]);
  };

  const removeFromHistory = async (id: string) => {
    if (currentUser && !id.startsWith('local-')) {
      await api(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
    }
    setHistory(prev => prev.filter(check => check.id !== id));
  };

  return (
    <SymptomContext.Provider
      value={{
        selectedSymptoms,
        addSymptom,
        removeSymptom,
        updateSymptom,
        clearSymptoms,
        analyzeSymptoms,
        conditions,
        engine,
        fallbackReason,
        triage,
        differentialDiagnosis,
        history,
        addToHistory,
        clearHistory,
        removeFromHistory,
      }}
    >
      {children}
    </SymptomContext.Provider>
  );
};

// Hook for using the symptom context
export const useSymptoms = () => useContext(SymptomContext);