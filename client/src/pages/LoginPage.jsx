import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { Navigate, useSearchParams } from "react-router-dom";
import Icon from "../components/Icon";
import { DESTINATION_LIST } from "../data/destinations";

const SLIDE_MS = 5000;

function friendlyAuthError(msg) {
  if (msg.includes("uppercase")) return "Password must include at least one uppercase letter (A-Z)";
  if (msg.includes("lowercase")) return "Password must include at least one lowercase letter (a-z)";
  if (msg.includes("symbol") || msg.includes("special")) return "Password must include at least one symbol (!@#$%^&*)";
  if (msg.includes("digit") || msg.includes("number")) return "Password must include at least one number (0-9)";
  if (msg.includes("least") && msg.includes("character")) return "Password must be at least 8 characters long";
  if (msg.includes("rate limit")) return "Too many attempts. Please wait a minute and try again.";
  if (msg.includes("already registered")) return "This email is already registered. Try signing in instead.";
  if (msg.includes("Invalid login")) return "Incorrect email or password. Please try again.";
  return msg;
}

export default function LoginPage() {
  const { user, signInWithGoogle, signInWithEmail, signUpWithEmail } = useAuth();
  const [searchParams] = useSearchParams();
  const [isSignUp, setIsSignUp] = useState(searchParams.get("mode") === "signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [slide, setSlide] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setSlide((s) => (s + 1) % DESTINATION_LIST.length), SLIDE_MS);
    return () => clearTimeout(t);
  }, [slide]);

  if (user) return <Navigate to="/" />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      if (isSignUp) {
        const { data, error } = await signUpWithEmail(email, password, fullName);
        if (error) throw error;
        if (data?.user && !data.session) {
          setSuccess("Account created! Check your email to confirm, then sign in.");
          setIsSignUp(false);
        }
      } else {
        const { error } = await signInWithEmail(email, password);
        if (error) throw error;
      }
    } catch (err) {
      setError(friendlyAuthError(err.message || "Authentication failed"));
    }
    setLoading(false);
  };

  const dest = DESTINATION_LIST[slide];

  return (
    <div className="login-page">
      {/* Left: form */}
      <div className="login-left">
        <div className="login-card rise">
          <div className="login-brand">
            <Icon name="plane" size={24} /> Voyanta
          </div>

          <div className="eyebrow" style={{ marginBottom: "0.75rem" }}>
            {isSignUp ? "New passport" : "Welcome back"}
          </div>
          <h1>
            {isSignUp ? (
              <>
                Start your <em>travel journal.</em>
              </>
            ) : (
              <>
                Plan trips <em>together.</em>
              </>
            )}
          </h1>
          <p className="subtitle">Wishlist places, vote as a group, and let AI draw the route.</p>

          <button
            className="btn btn-google"
            style={{ width: "100%", padding: "0.8rem" }}
            onClick={signInWithGoogle}
            type="button"
          >
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
            Continue with Google
          </button>

          <div className="divider">or with email</div>

          <form onSubmit={handleSubmit}>
            {isSignUp && (
              <div className="form-group">
                <label>Full name</label>
                <input
                  className="form-input"
                  type="text"
                  placeholder="Asha Mehta"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
            )}
            <div className="form-group">
              <label>Email</label>
              <input
                className="form-input"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label>Password</label>
              <input
                className="form-input"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
              />
            </div>

            {error && <p className="form-msg form-msg--error">{error}</p>}
            {success && <p className="form-msg form-msg--ok">{success}</p>}

            <button className="btn btn-primary btn-lg" style={{ width: "100%" }} disabled={loading}>
              {loading ? "Please wait…" : isSignUp ? "Create account" : "Sign in"}
              {!loading && <Icon name="arrow" size={18} />}
            </button>
          </form>

          <p className="login-switch">
            {isSignUp ? "Already have an account?" : "New to Voyanta?"}{" "}
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                setIsSignUp(!isSignUp);
                setError("");
                setSuccess("");
              }}
            >
              {isSignUp ? "Sign in" : "Create an account"}
            </button>
          </p>
        </div>
      </div>

      {/* Right: rotating destination photos */}
      <div className="login-right" aria-hidden="true">
        {DESTINATION_LIST.map((d, i) => (
          <div
            key={d.code}
            className={`login-photo${i === slide ? " login-photo--on" : ""}`}
            style={{ backgroundImage: `url(${d.photo(1600)})` }}
          />
        ))}
        <div className="login-overlay">
          <div className="login-overlay-top">
            <span>Voyanta · Field notes</span>
            <span>{dest.coords}</span>
          </div>
          <div>
            <h2 className="serif">
              Go somewhere
              <br />
              <em>with your people.</em>
            </h2>
            <div className="login-dest">
              <div>
                <div className="eyebrow" style={{ color: "var(--saffron)" }}>
                  {dest.code} · {dest.region}
                </div>
                <div className="login-dest-name">{dest.name}</div>
                <div className="login-dest-tag">{dest.tagline}</div>
              </div>
              <div className="login-dots">
                {DESTINATION_LIST.map((d, i) => (
                  <button key={d.code} className={i === slide ? "on" : ""} onClick={() => setSlide(i)} tabIndex={-1} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
