import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth, UserRole } from '../contexts/AuthContext';
import { errorMessage } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { User, Stethoscope, ShieldCheck, ArrowRight } from 'lucide-react';

const MEDICAL_SPECIALTIES = [
  'Pulmonologist / Respiratory Specialist',
  'Cardiologist',
  'Neurologist',
  'Dermatologist',
  'Gastroenterologist',
  'General Physician / Internist',
  'ENT Specialist / Otolaryngologist',
  'Orthopedic / Musculoskeletal Specialist',
  'Infectious Disease Specialist',
];

const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [role, setRole] = useState<UserRole>('patient');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Doctor-specific fields
  const [specialty, setSpecialty] = useState(MEDICAL_SPECIALTIES[0]);
  const [hospital, setHospital] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [experienceYears, setExperienceYears] = useState('');
  const [bio, setBio] = useState('');

  // Patient-specific fields
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('Prefer not to say');
  const [existingConditions, setExistingConditions] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acceptTerms, setAcceptTerms] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !email.trim()) {
      setError('Please provide your name and email address.');
      return;
    }
    if (password.length < 10) {
      setError('Password must be at least 10 characters.');
      return;
    }
    if (!acceptTerms) {
      setError('Please confirm you are 18 or older and accept the Terms and Privacy Policy.');
      return;
    }
    if (role === 'patient' && age && parseInt(age, 10) < 18) {
      setError('MediScan accounts are for people aged 18 or over.');
      return;
    }
    if (role === 'doctor' && (!hospital.trim() || !licenseNumber.trim())) {
      setError('Doctors must give their hospital or clinic and their registration number.');
      return;
    }

    setIsLoading(true);
    try {
      // Only these fields are sent; the server decides the account's id,
      // status and permissions, whatever a modified request might claim.
      if (role === 'doctor') {
        await register({
          role: 'doctor',
          name,
          email,
          password,
          acceptTerms,
          specialty,
          hospital,
          licenseNumber,
          experienceYears: experienceYears ? parseInt(experienceYears, 10) : undefined,
          bio: bio || undefined,
        });
        addToast('success', 'Account created. We will verify your registration before patients can reach you.');
        navigate('/doctor-portal');
      } else {
        await register({
          role: 'patient',
          name,
          email,
          password,
          acceptTerms,
          age: age ? parseInt(age, 10) : undefined,
          gender,
          existingConditions: existingConditions
            ? existingConditions.split(',').map((s) => s.trim()).filter(Boolean)
            : [],
          emergencyContact: emergencyContact || undefined,
        });
        addToast('success', `Welcome ${name}! Your account is ready.`);
        navigate('/');
      }
    } catch (err) {
      setError(errorMessage(err, 'Registration failed. Please try again.'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-xl w-full mx-auto space-y-6">
        {/* Header */}
        <div className="text-center">
          <div className="bg-[rgb(var(--ink))] hover:bg-[rgb(var(--field-low))] inline-flex items-center justify-center w-12 h-12 rounded-lg text-white mb-3">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="app-title">
            Create your MediScan account
          </h1>
          <p className="mt-1 text-sm text-[rgb(var(--ink-soft))]">
            Join as a patient to track health or as a licensed doctor to review clinical assessments
          </p>
        </div>

        {/* Form Container */}
        <div className="app-panel bg-white/95 p-6 sm:p-8 rounded-lg border border-slate-200/80">
          {/* Role Switcher */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[rgb(var(--app-raised))]/90 rounded-lg mb-6">
            <button
              type="button"
              onClick={() => setRole('patient')}
              className={`flex items-center justify-center gap-2 py-2.5 text-[0.8125rem] font-bold rounded-lg transition-colors ${
 role === 'patient'
 ? 'bg-white text-[rgb(var(--ink))] border border-slate-200/60'
 : 'text-slate-600 hover:text-slate-900'
 }`}
            >
              <User className="w-4 h-4" />
              <span>I am a Patient</span>
            </button>

            <button
              type="button"
              onClick={() => setRole('doctor')}
              className={`flex items-center justify-center gap-2 py-2.5 text-[0.8125rem] font-bold rounded-lg transition-colors ${
 role === 'doctor'
 ? 'bg-white text-[rgb(var(--ink))] border border-slate-200/60'
 : 'text-slate-600 hover:text-slate-900'
 }`}
            >
              <Stethoscope className="w-4 h-4" />
              <span>I am a Doctor</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Common Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[0.8125rem] font-bold text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  autoComplete="name"
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={role === 'doctor' ? 'e.g., Aris Thorne' : 'e.g., Jane Smith'}
                  className="w-full px-3.5 py-2.5 text-sm bg-[rgb(var(--app-ground))] border border-slate-200 rounded-lg focus:outline-none focus:border-[rgb(var(--app-border))] focus:ring-4 focus:ring-[rgb(var(--app-border))]/10 transition-colors text-slate-900"
                  required
                />
              </div>

              <div>
                <label className="block text-[0.8125rem] font-bold text-slate-700 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={role === 'doctor' ? 'doctor@hospital.org' : 'patient@gmail.com'}
                  className="w-full px-3.5 py-2.5 text-sm bg-[rgb(var(--app-ground))] border border-slate-200 rounded-lg focus:outline-none focus:border-[rgb(var(--app-border))] focus:ring-4 focus:ring-[rgb(var(--app-border))]/10 transition-colors text-slate-900"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-[0.8125rem] font-bold text-slate-700 mb-1.5">
                Password
              </label>
              <input
                type="password"
                autoComplete="new-password"
                minLength={10}
                maxLength={128}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 10 characters"
                className="w-full px-3.5 py-2.5 text-sm bg-[rgb(var(--app-ground))] border border-slate-200 rounded-lg focus:outline-none focus:border-[rgb(var(--app-border))] focus:ring-4 focus:ring-[rgb(var(--app-border))]/10 transition-colors text-slate-900"
              />
            </div>

            {/* Doctor-Specific Fields */}
            {role === 'doctor' ? (
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <div className="p-3 bg-[rgb(var(--app-raised))]/60 rounded-lg border border-teal-100 text-[0.8125rem] text-[rgb(var(--ink))]">
                  <strong>Verification:</strong> We check your registration number before your profile is listed or any patient data is shared with you. Until then your account stays pending.
                </div>

                <div>
                  <label className="block text-[0.8125rem] font-bold text-slate-700 mb-1.5">
                    Medical Specialty
                  </label>
                  <select
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[rgb(var(--app-ground))] border border-slate-200 rounded-lg focus:outline-none focus:border-[rgb(var(--app-border))] focus:ring-4 focus:ring-[rgb(var(--app-border))]/10 transition-colors text-slate-900"
                  >
                    {MEDICAL_SPECIALTIES.map((spec) => (
                      <option key={spec} value={spec}>
                        {spec}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[0.8125rem] font-bold text-slate-700 mb-1.5">
                      Hospital / Clinic Name
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      required
                      value={hospital}
                      onChange={(e) => setHospital(e.target.value)}
                      placeholder="Where you practise"
                      className="w-full px-3.5 py-2.5 text-sm bg-[rgb(var(--app-ground))] border border-slate-200 rounded-lg focus:outline-none focus:border-[rgb(var(--app-border))] focus:ring-4 focus:ring-[rgb(var(--app-border))]/10 transition-colors text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.8125rem] font-bold text-slate-700 mb-1.5">
                      License / Registration #
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      required
                      value={licenseNumber}
                      onChange={(e) => setLicenseNumber(e.target.value)}
                      placeholder="Your NMC / state council number"
                      className="w-full px-3.5 py-2.5 text-sm bg-[rgb(var(--app-ground))] border border-slate-200 rounded-lg focus:outline-none focus:border-[rgb(var(--app-border))] focus:ring-4 focus:ring-[rgb(var(--app-border))]/10 transition-colors text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[0.8125rem] font-bold text-slate-700 mb-1.5">
                    Years of Clinical Practice
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[rgb(var(--app-ground))] border border-slate-200 rounded-lg focus:outline-none focus:border-[rgb(var(--app-border))] focus:ring-4 focus:ring-[rgb(var(--app-border))]/10 transition-colors text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-[0.8125rem] font-bold text-slate-700 mb-1.5">
                    Professional Bio
                  </label>
                  <textarea
                    rows={2}
                    maxLength={600}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Brief background of clinical experience and areas of sub-specialization..."
                    className="w-full px-3.5 py-2.5 text-sm bg-[rgb(var(--app-ground))] border border-slate-200 rounded-lg focus:outline-none focus:border-[rgb(var(--app-border))] focus:ring-4 focus:ring-[rgb(var(--app-border))]/10 transition-colors text-slate-900"
                  />
                </div>
              </div>
            ) : (
              /* Patient-Specific Fields */
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[0.8125rem] font-bold text-slate-700 mb-1.5">
                      Age
                    </label>
                    <input
                      type="number"
                      min="18"
                      max="120"
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[rgb(var(--app-ground))] border border-slate-200 rounded-lg focus:outline-none focus:border-[rgb(var(--app-border))] focus:ring-4 focus:ring-[rgb(var(--app-border))]/10 transition-colors text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.8125rem] font-bold text-slate-700 mb-1.5">
                      Gender
                    </label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[rgb(var(--app-ground))] border border-slate-200 rounded-lg focus:outline-none focus:border-[rgb(var(--app-border))] focus:ring-4 focus:ring-[rgb(var(--app-border))]/10 transition-colors text-slate-900"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Non-binary">Non-binary</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[0.8125rem] font-bold text-slate-700 mb-1.5">
                    Pre-Existing Medical Conditions (comma-separated)
                  </label>
                  <input
                    type="text"
                    maxLength={1000}
                    value={existingConditions}
                    onChange={(e) => setExistingConditions(e.target.value)}
                    placeholder="e.g., Asthma, Type 2 Diabetes, Hypertension"
                    className="w-full px-3.5 py-2.5 text-sm bg-[rgb(var(--app-ground))] border border-slate-200 rounded-lg focus:outline-none focus:border-[rgb(var(--app-border))] focus:ring-4 focus:ring-[rgb(var(--app-border))]/10 transition-colors text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-[0.8125rem] font-bold text-slate-700 mb-1.5">
                    Emergency Contact Number
                  </label>
                  <input
                    type="tel"
                    maxLength={20}
                    value={emergencyContact}
                    onChange={(e) => setEmergencyContact(e.target.value)}
                    placeholder="e.g., +1 (555) 019-2834"
                    className="w-full px-3.5 py-2.5 text-sm bg-[rgb(var(--app-ground))] border border-slate-200 rounded-lg focus:outline-none focus:border-[rgb(var(--app-border))] focus:ring-4 focus:ring-[rgb(var(--app-border))]/10 transition-colors text-slate-900"
                  />
                </div>
              </div>
            )}

            <label className="flex items-start gap-2.5 pt-2 text-[0.8125rem] text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                required
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[rgb(var(--ink))]"
              />
              <span>
                I am 18 or older, and I agree to the{' '}
                <Link to="/terms" target="_blank" className="font-bold text-[rgb(var(--ink))] underline">Terms &amp; Conditions</Link>{' '}
                and the{' '}
                <Link to="/privacy" target="_blank" className="font-bold text-[rgb(var(--ink))] underline">Privacy Policy</Link>,
                including MediScan storing the health information I enter.
              </span>
            </label>

            {error && (
              <p role="alert" className="text-[0.8125rem] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <div className="pt-3">
              <button
                type="submit"
                disabled={isLoading}
                className="bg-[rgb(var(--ink))] hover:bg-[rgb(var(--field-low))] w-full flex items-center justify-center gap-2 py-3 px-4 rounded-lg text-white font-bold text-sm active:scale-[0.99] transition-colors disabled:opacity-50"
              >
                <span>{isLoading ? 'Creating Account...' : `Complete ${role === 'doctor' ? 'Doctor' : 'Patient'} Registration`}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-100 text-center">
            <p className="text-[0.8125rem] text-[rgb(var(--ink-soft))]">
              Already registered?{' '}
              <Link to="/login" className="font-bold text-[rgb(var(--ink))] hover:text-[rgb(var(--ink))]">
                Sign in here
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;
