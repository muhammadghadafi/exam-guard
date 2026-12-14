import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Eye, EyeOff, Save } from "lucide-react";
import api from "../helpers/api";
import Button from "./Button";

const inputClass = "h-11 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary-500 focus:ring-4 focus:ring-primary-100 disabled:cursor-not-allowed disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-primary-900 dark:disabled:bg-slate-800";
const labelClass = "mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300";

// user diisi saat edit; isSelf = admin sedang mengedit akunnya sendiri (role tidak boleh diganti)
export default function UserForm({ formName, handleSubmit, user, loading = false, isSelf = false }) {
    const [form, setForm] = useState({
        name: "",
        username: "",
        password: "",
        role: "Siswa",
        classId: ""
    });
    const [classes, setClasses] = useState([]);
    const [showPassword, setShowPassword] = useState(false);

    // Mengubah nilai form berdasarkan input
    function handleForm(value, fieldName) {
        setForm((oldValue) => {
            return {
                ...oldValue,
                [fieldName]: value
            };
        });
    }

    // Mengambil data kelas untuk pilihan
    async function fetchClasses() {
        try {
            const { data } = await api.get("/classes");

            setClasses(data.classes);
        } catch {
            setClasses([]);
        }
    }

    useEffect(() => {
        fetchClasses();
    }, []);

    useEffect(() => {
        if (user) {
            setForm({
                name: user.name || "",
                username: user.username || "",
                password: "",
                role: user.role || "Siswa",
                classId: user.classId || ""
            });
        }
    }, [user]);

    return (
        <>
            <form onSubmit={(e) => handleSubmit(e, form)} className="space-y-5 rounded-2xl bg-white p-5 ring-1 ring-slate-200 sm:p-6 dark:bg-slate-900 dark:ring-slate-800">
                {/* Role */}
                <fieldset>
                    <legend className={labelClass}>Role</legend>
                    <div className="grid grid-cols-3 gap-2">
                        {["Siswa", "Guru", "Admin"].map((role) => (
                            <label
                                key={role}
                                className={`flex h-11 items-center justify-center rounded-xl text-sm font-semibold ring-1 transition ${form.role === role
                                    ? "bg-primary-700 text-white ring-primary-700 dark:bg-primary-600 dark:ring-primary-600"
                                    : "text-slate-600 ring-slate-300 hover:bg-slate-50 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800"} ${isSelf ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
                            >
                                <input
                                    type="radio"
                                    name="role"
                                    value={role}
                                    checked={form.role === role}
                                    disabled={isSelf}
                                    onChange={(e) => handleForm(e.target.value, "role")}
                                    className="sr-only"
                                />
                                {role}
                            </label>
                        ))}
                    </div>
                    {isSelf && <p className="mt-1.5 text-xs text-slate-500">Role akun sendiri tidak bisa diganti.</p>}
                </fieldset>

                <div className="grid gap-5 sm:grid-cols-2">
                    {/* Nama */}
                    <div className="sm:col-span-2">
                        <label htmlFor="name" className={labelClass}>Nama lengkap</label>
                        <input
                            id="name"
                            value={form.name}
                            onChange={(e) => handleForm(e.target.value, "name")}
                            placeholder="Contoh: Aisyah Putri"
                            className={inputClass}
                        />
                    </div>

                    {/* Username */}
                    <div>
                        <label htmlFor="username" className={labelClass}>{form.role === "Siswa" ? "NIS" : "Username"}</label>
                        <input
                            id="username"
                            value={form.username}
                            onChange={(e) => handleForm(e.target.value, "username")}
                            placeholder={form.role === "Siswa" ? "Contoh: 2024001" : "Contoh: siti.rahmawati"}
                            autoCapitalize="none"
                            spellCheck="false"
                            className={inputClass}
                        />
                    </div>

                    {/* Kelas (siswa saja) */}
                    {form.role === "Siswa" && (
                        <div>
                            <label htmlFor="classId" className={labelClass}>Kelas</label>
                            <select
                                id="classId"
                                value={form.classId}
                                onChange={(e) => handleForm(e.target.value, "classId")}
                                className={inputClass}
                            >
                                <option value="">Pilih kelas</option>
                                {classes.map((el) => (
                                    <option key={el.id} value={el.id}>{el.name}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    {/* Password */}
                    <div className="sm:col-span-2">
                        <label htmlFor="password" className={labelClass}>
                            {user ? "Password baru" : "Password"}
                        </label>
                        <div className="relative">
                            <input
                                id="password"
                                type={showPassword ? "text" : "password"}
                                value={form.password}
                                onChange={(e) => handleForm(e.target.value, "password")}
                                placeholder={user ? "Kosongkan kalau tidak diganti" : "Minimal 6 karakter"}
                                autoComplete="new-password"
                                className={`${inputClass} pr-12`}
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute top-1/2 right-1.5 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                                aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                            >
                                {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                            </button>
                        </div>
                    </div>
                </div>

                <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-5 sm:flex-row sm:justify-end dark:border-slate-800">
                    <Link
                        to="/users"
                        className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800"
                    >
                        Batal
                    </Link>
                    <Button buttonName={formName} icon={Save} loading={loading} />
                </div>
            </form>
        </>
    );
}
