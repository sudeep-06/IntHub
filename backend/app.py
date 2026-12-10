import hashlib
import os
from datetime import datetime, timezone

from flask import Flask, render_template, request, jsonify, session, redirect, url_for
from flask_sqlalchemy import SQLAlchemy

basedir = os.path.abspath(os.path.dirname(__file__))

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("INTHUB_SECRET", "inthub-dev-key-change-in-production")
app.config["SQLALCHEMY_DATABASE_URI"] = (
    os.environ.get(
        "DATABASE_URL",
        f"sqlite:///{os.path.join(basedir, 'instance', 'inthub.db')}",
    )
    or "sqlite:///"
)
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

db = SQLAlchemy(app)


# ── Models ──────────────────────────────────────────────────────────────


class Users(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(256), nullable=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    profiles = db.relationship("Profiles", back_populates="owner", uselist=False)
    saved_jobs = db.relationship("SavedJobs", back_populates="user", cascade="all, delete-orphan")
    applications = db.relationship("Applications", back_populates="user", cascade="all, delete-orphan")
    search_history = db.relationship("SearchHistory", back_populates="user", cascade="all, delete-orphan")


class Profiles(db.Model):
    __tablename__ = "profiles"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), unique=True, nullable=False)
    name = db.Column(db.String(120), nullable=False)
    skills = db.Column(db.Text, nullable=True)  # JSON-ish comma-separated
    resume_url = db.Column(db.String(300), nullable=True)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = db.Column(
        db.DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc)
    )

    owner = db.relationship("Users", back_populates="profiles")


class SavedJobs(db.Model):
    __tablename__ = "saved_jobs"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    job_id = db.Column(db.String(120), nullable=False)  # e.g. "rem-12345" or "arb-xyz"
    title = db.Column(db.String(250), nullable=False)
    company = db.Column(db.String(150), nullable=False)
    location = db.Column(db.String(150), nullable=True)
    remote = db.Column(db.Boolean, default=False, nullable=False)
    source = db.Column(db.String(50), nullable=False)  # "Remotive" or "Arbeitnow"
    saved_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    user = db.relationship("Users", back_populates="saved_jobs")


class Applications(db.Model):
    __tablename__ = "applications"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    job_id = db.Column(db.String(120), nullable=False)
    status = db.Column(db.String(50), default="applied", nullable=False)  # applied | interviewing | accepted | rejected
    applied_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = db.Column(
        db.DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc)
    )

    user = db.relationship("Users", back_populates="applications")


class SearchHistory(db.Model):
    __tablename__ = "search_history"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    query = db.Column(db.String(200), nullable=False)
    results_count = db.Column(db.Integer, default=0, nullable=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))


# ── Helpers ─────────────────────────────────────────────────────────────


def _hash_pw(pw: str) -> str:
    return hashlib.sha256(pw.encode("utf-8")).hexdigest()


def _init_db():
    """Create tables if they don't exist; idempotent."""
    with app.app_context():
        db.create_all()


# ── Auth helpers ────────────────────────────────────────────────────────


def _login_user(user: Users):
    session["user_id"] = user.id
    session["username"] = user.username


def _logout_user():
    session.pop("user_id", None)
    session.pop("username", None)


def _auth_required(f):
    """Decorator: redirect to /login if no user in session."""

    from functools import wraps

    @wraps(f)
    def wrapped(*args, **kwargs):
        if "user_id" not in session:
            return jsonify({"error": "unauthenticated"}), 401
        return f(*args, **kwargs)

    return wrapped


# ── Routes ──────────────────────────────────────────────────────────────


@app.route("/")
def index():
    return redirect(url_for("dashboard"))


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "GET":
        return render_template("auth/login.html")

    username = (request.form.get("username") or "").strip()
    password = (request.form.get("password") or "").strip()

    if not username or not password:
        return render_template("auth/login.html", error="Username and password required"), 400

    user = Users.query.filter_by(username=username).first()
    if not user or user.password_hash != _hash_pw(password):
        return render_template("auth/login.html", error="Invalid username or password"), 401

    _login_user(user)
    return jsonify({"ok": True, "user": {"id": user.id, "username": user.username}})


@app.route("/register", methods=["GET", "POST"])
def register():
    if request.method == "GET":
        return render_template("auth/register.html")

    username = (request.form.get("username") or "").strip()
    email = (request.form.get("email") or "").strip()
    password = (request.form.get("password") or "").strip()

    if not username or not email or not password:
        return render_template("auth/register.html", error="All fields required"), 400

    if Users.query.filter_by(username=username).first():
        return render_template("auth/register.html", error="Username already taken"), 400

    user = Users(
        username=username,
        password_hash=_hash_pw(password),
    )
    db.session.add(user)
    db.session.commit()

    _login_user(user)
    return jsonify({"ok": True, "user": {"id": user.id, "username": user.username}})


@app.route("/api/login", methods=["POST"])
def api_login():
    username = (request.form.get("username") or "").strip()
    password = (request.form.get("password") or "").strip()

    if not username or not password:
        return jsonify({"error": "Username and password required"}), 400

    user = Users.query.filter_by(username=username).first()
    if not user or user.password_hash != _hash_pw(password):
        return jsonify({"error": "Invalid username or password"}), 401

    _login_user(user)
    return jsonify({"ok": True, "user": {"id": user.id, "username": user.username}})


@app.route("/api/register", methods=["POST"])
def api_register():
    username = (request.form.get("username") or "").strip()
    email = (request.form.get("email") or "").strip()
    password = (request.form.get("password") or "").strip()

    if not username or not email or not password:
        return jsonify({"error": "All fields required"}), 400

    if Users.query.filter_by(username=username).first():
        return jsonify({"error": "Username already taken"}), 400

    user = Users(username=username, password_hash=_hash_pw(password))
    db.session.add(user)
    db.session.commit()

    _login_user(user)
    return jsonify({"ok": True, "user": {"id": user.id, "username": user.username}})


@app.route("/api/profile", methods=["GET", "POST"])
@_auth_required
def api_profile():
    user = Users.query.get(session["user_id"])
    if not user:
        return jsonify({"error": "user not found"}), 404

    profile = user.profiles.first()
    if not profile:
        profile = Profiles(user_id=user.id, name=username, skills="")
        db.session.add(profile)
        db.session.commit()

    return jsonify(
        {
            "ok": True,
            "profile": {
                "id": profile.id,
                "name": profile.name,
                "skills": profile.skills or "",
                "resume_url": profile.resume_url or "",
            },
        }
    )


@app.route("/api/profile", methods=["PUT"])
@_auth_required
def api_profile_update():
    user = Users.query.get(session["user_id"])
    if not user:
        return jsonify({"error": "user not found"}), 404

    data = request.get_json()
    profile = user.profiles.first()

    if not profile:
        profile = Profiles(user_id=user.id, name="", skills="")
        db.session.add(profile)

    if "name" in data:
        profile.name = data["name"]
    if "skills" in data:
        profile.skills = ", ".join(data["skills"] or [])
    if "resume_url" in data:
        profile.resume_url = data["resume_url"]

    db.session.commit()
    return jsonify({"ok": True, "profile": {"id": profile.id, "name": profile.name, "skills": profile.skills or "", "resume_url": profile.resume_url or ""}})


@app.route("/api/search", methods=["GET"])
@_auth_required
def api_search():
    query = (request.args.get("query") or "").strip()
    remote_only = request.args.get("remote") == "1"

    # Build search payload for external APIs
    results = []

    # Remotive
    try:
        import urllib.request
        u = f"https://remotive.com/api/remote-jobs?limit=60&search={urllib.parse.quote(query or 'intern')}"
        with urllib.request.urlopen(u, timeout=15) as resp:
            data = resp.read()
        import json
        payload = json.loads(data)
        for j in (payload.get("jobs") or []):
            title = j.get("title", "")
            company = j.get("company_name", "")
            location = j.get("candidate_required_location") or ""
            remote = j.get("remote", False)
            tags = j.get("tags") or []
            url = j.get("url", "")
            # Simple skill matching based on title/tags
            results.append(
                {
                    "id": f"rem-{j.get('id', '')}",
                    "title": title,
                    "company": company,
                    "location": location,
                    "remote": remote,
                    "tags": tags,
                    "source": "Remotive",
                    "salary": j.get("salary", ""),
                    "type": j.get("job_type", ""),
                    "date": j.get("publication_date"),
                }
            )
    except Exception as e:
        app.logger.warning(f"Remotive fetch error: {e}")

    # Arbeitnow
    try:
        import urllib.request
        u = "https://www.arbeitnow.com/api/job-board-api"
        with urllib.request.urlopen(u, timeout=15) as resp:
            data = resp.read()
        import json
        payload = json.loads(data)
        for j in (payload.get("data") or []):
            title = j.get("title", "")
            company = j.get("company_name", "")
            location = j.get("location") or ""
            remote = bool(j.get("remote"))
            tags = j.get("tags") or []
            url = j.get("url", "")
            job_types = j.get("job_types") or []
            results.append(
                {
                    "id": f"arb-{j.get('slug', '')}",
                    "title": title,
                    "company": company,
                    "location": location,
                    "remote": remote,
                    "tags": tags,
                    "source": "Arbeitnow",
                    "salary": "",
                    "type": job_types[0] if job_types else "",
                    "date": j.get("created_at", 0) * 1000,
                }
            )
    except Exception as e:
        app.logger.warning(f"Arbeitnow fetch error: {e}")

    # Sort by relevance: jobs with more recent dates first, then remote flag
    results.sort(key=lambda j: (j.get("date") or 0), reverse=True)

    return jsonify({"ok": True, "jobs": results, "count": len(results)})


@app.route("/api/save-job", methods=["POST"])
@_auth_required
def api_save_job():
    data = request.get_json()
    job_id = (data.get("job_id") or "").strip()
    job_data = data.get("job") or {}

    if not job_id:
        return jsonify({"error": "job_id required"}), 400

    # Check if already saved
    existing = SavedJobs.query.filter_by(user_id=session["user_id"], job_id=job_id).first()
    if existing:
        return jsonify({"ok": True, "already_saved": True})

    # Save the job
    saved = SavedJobs(
        user_id=session["user_id"],
        job_id=job_id,
        title=job_data.get("title", "Untitled"),
        company=job_data.get("company", "Unknown"),
        location=job_data.get("location", ""),
        remote=job_data.get("remote", False),
        source=job_data.get("source", "Remotive"),
    )
    db.session.add(saved)
    db.session.commit()

    return jsonify({"ok": True, "already_saved": False})


@app.route("/api/track-application", methods=["POST"])
@_auth_required
def api_track_application():
    data = request.get_json()
    job_id = (data.get("job_id") or "").strip()
    status = (data.get("status") or "applied").strip()

    if not job_id:
        return jsonify({"error": "job_id required"}), 400

    # Check existing
    existing = Applications.query.filter_by(user_id=session["user_id"], job_id=job_id).first()
    if existing:
        existing.status = status
        existing.updated_at = datetime.now(timezone.utc)
        db.session.commit()
    else:
        app_record = Applications(
            user_id=session["user_id"],
            job_id=job_id,
            status=status,
        )
        db.session.add(app_record)
        db.session.commit()

    return jsonify({"ok": True, "status": existing.status if existing else app_record.status})


@app.route("/api/logout", methods=["POST"])
@_auth_required
def api_logout():
    _logout_user()
    return jsonify({"ok": True})


# ── Error handlers ──────────────────────────────────────────────────────


@app.errorhandler(404)
def not_found(_):
    return jsonify({"error": "not found"}), 404


@app.errorhandler(500)
def server_error(exc):
    return jsonify({"error": "internal server error", "details": str(exc)}), 500


# ── Init ────────────────────────────────────────────────────────────────


if __name__ == "__main__":
    _init_db()
    app.run(host="0.0.0.0", port=8080, debug=True)