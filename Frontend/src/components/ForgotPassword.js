import React, { useEffect, useState } from 'react';
import axios from 'axios';

const API = 'http://localhost:5000/api/auth';

const ForgotPassword = ({ onBack }) => {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  // Resend ko countdown
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const request = async (path, body, next) => {
    setBusy(true);
    setError('');
    try {
      await axios.post(`${API}/${path}`, body);
      next();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not reach the server.');
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () =>
    request('forgot-password', { email: email.trim() }, () => {
      setStep(2);
      setCode('');
      setWait(60);
    });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (step === 1) return sendCode();
    if (code.length !== 6) return setError('Enter the 6-digit code from your email.');
    if (password !== confirm) return setError('Passwords do not match.');
    request('reset-password', { email: email.trim(), code, password }, () => setStep(3));
  };

  const subtitle = {
    1: 'Enter your email to get a reset code',
    2: `If ${email} is registered, a 6-digit code was sent. Check Inbox and Spam.`,
    3: 'You can now log in with your new password'
  };

  return (
    <div className="row justify-content-center align-items-center min-vh-100">
      <div className="col-12 col-md-6 col-lg-4">
        <div className="card border-0 shadow-lg rounded-4 p-4">
          <div className="card-body">
            <h3 className="fw-bold text-center mb-1">
              {step === 3 ? 'Password Changed' : 'Reset Password'}
            </h3>
            <p className="text-muted text-center small mb-4">{subtitle[step]}</p>

            {error && <div className="alert alert-danger py-2 small rounded-3">{error}</div>}

            {step < 3 && (
              <form onSubmit={handleSubmit}>
                {step === 1 ? (
                  <div className="mb-3">
                    <label className="form-label small fw-bold">Email Address</label>
                    <input type="email" className="form-control" placeholder="name@example.com"
                      value={email} onChange={(e) => setEmail(e.target.value)} required />
                  </div>
                ) : (
                  <>
                    <div className="mb-3">
                      <label className="form-label small fw-bold">6-digit Code</label>
                      <input type="text" name="otp" inputMode="numeric" autoComplete="one-time-code"
                        className="form-control form-control-lg text-center fw-bold"
                        style={{ letterSpacing: 8 }} placeholder="------" maxLength={6}
                        value={code}
                        onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold">New Password</label>
                      <input type={show ? 'text' : 'password'} className="form-control"
                        autoComplete="new-password" minLength={6} placeholder="At least 6 characters"
                        value={password} onChange={(e) => setPassword(e.target.value)} required />
                    </div>
                    <div className="mb-2">
                      <label className="form-label small fw-bold">Confirm Password</label>
                      <input type={show ? 'text' : 'password'} className="form-control"
                        autoComplete="new-password" placeholder="Re-enter new password"
                        value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
                    </div>
                    <div className="form-check mb-3">
                      <input type="checkbox" id="show" className="form-check-input"
                        checked={show} onChange={() => setShow(!show)} />
                      <label htmlFor="show" className="form-check-label small">Show password</label>
                    </div>
                  </>
                )}

                <button type="submit" className="btn btn-primary w-100 py-2 fw-bold rounded-3"
                  disabled={busy}>
                  {busy ? 'Please wait...' : step === 1 ? 'Send Code' : 'Reset Password'}
                </button>

                {step === 2 && (
                  <div className="text-center mt-2">
                    <button type="button" className="btn btn-link btn-sm text-decoration-none"
                      disabled={busy || wait > 0} onClick={sendCode}>
                      {wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}
                    </button>
                  </div>
                )}
              </form>
            )}

            <div className="text-center mt-3">
              <button type="button" className="btn btn-link p-0 small fw-bold text-decoration-none"
                onClick={onBack}>
                Back to Login
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;