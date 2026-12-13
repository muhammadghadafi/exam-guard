import { BrowserRouter, Routes, Route, Navigate } from "react-router";
import BaseLayout from "./views/BaseLayout";
import EmptyState from "./components/EmptyState";

// Halaman awal setelah login, per role
const homePaths = {
    Admin: "/users",
    Guru: "/exams",
    Siswa: "/student"
};

function RoleRoute({ roles, children }) {
    const user = JSON.parse(localStorage.getItem("user") || "null");

    if (!roles.includes(user?.role)) {
        return <Navigate to={homePaths[user?.role] || "/login"} replace />;
    }

    return children;
}

// Arahkan "/" ke halaman awal sesuai role
function HomeRedirect() {
    const user = JSON.parse(localStorage.getItem("user") || "null");

    if (!localStorage.getItem("token")) {
        return <Navigate to="/login" replace />;
    }

    return <Navigate to={homePaths[user?.role] || "/login"} replace />;
}

// sementara: halaman yang belum dibuat
const comingSoon = (name) => <EmptyState title={name} description="Halaman ini sedang dibuat." />;

function App() {
    return (
        <>
            <BrowserRouter>
                <Routes>
                    <Route path="/" element={<HomeRedirect />} />
                    <Route path="/login" element={comingSoon("Login")} />

                    <Route element={<BaseLayout />}>
                        {/* Siswa */}
                        <Route path="/student" element={<RoleRoute roles={["Siswa"]}>{comingSoon("Daftar Ujian")}</RoleRoute>} />

                        {/* Admin & Guru */}
                        <Route path="/exams" element={<RoleRoute roles={["Admin", "Guru"]}>{comingSoon("Ujian")}</RoleRoute>} />
                        <Route path="/exams/add" element={<RoleRoute roles={["Admin", "Guru"]}>{comingSoon("Tambah Ujian")}</RoleRoute>} />
                        <Route path="/exams/:id" element={<RoleRoute roles={["Admin", "Guru"]}>{comingSoon("Detail Ujian")}</RoleRoute>} />
                        <Route path="/exams/:id/edit" element={<RoleRoute roles={["Admin", "Guru"]}>{comingSoon("Edit Ujian")}</RoleRoute>} />
                        <Route path="/exams/:id/questions/add" element={<RoleRoute roles={["Admin", "Guru"]}>{comingSoon("Tambah Soal")}</RoleRoute>} />
                        <Route path="/questions/:id/edit" element={<RoleRoute roles={["Admin", "Guru"]}>{comingSoon("Edit Soal")}</RoleRoute>} />
                        <Route path="/exams/:id/monitor" element={<RoleRoute roles={["Admin", "Guru"]}>{comingSoon("Monitor")}</RoleRoute>} />
                        <Route path="/exams/:id/results" element={<RoleRoute roles={["Admin", "Guru"]}>{comingSoon("Hasil Ujian")}</RoleRoute>} />
                        <Route path="/attempts/:id" element={<RoleRoute roles={["Admin", "Guru"]}>{comingSoon("Detail Jawaban")}</RoleRoute>} />

                        {/* Admin */}
                        <Route path="/users" element={<RoleRoute roles={["Admin"]}>{comingSoon("Pengguna")}</RoleRoute>} />
                        <Route path="/users/add" element={<RoleRoute roles={["Admin"]}>{comingSoon("Tambah Pengguna")}</RoleRoute>} />
                        <Route path="/users/import" element={<RoleRoute roles={["Admin"]}>{comingSoon("Import Excel")}</RoleRoute>} />
                        <Route path="/users/:id/edit" element={<RoleRoute roles={["Admin"]}>{comingSoon("Edit Pengguna")}</RoleRoute>} />
                        <Route path="/classes" element={<RoleRoute roles={["Admin"]}>{comingSoon("Kelas")}</RoleRoute>} />
                        <Route path="/subjects" element={<RoleRoute roles={["Admin"]}>{comingSoon("Mata Pelajaran")}</RoleRoute>} />
                    </Route>

                    {/* Layar penuh tanpa navbar */}
                    <Route element={<BaseLayout showNavbar={false} />}>
                        <Route path="/student/attempts/:id" element={<RoleRoute roles={["Siswa"]}>{comingSoon("Ruang Ujian")}</RoleRoute>} />
                        <Route path="/exams/:id/token" element={<RoleRoute roles={["Admin", "Guru"]}>{comingSoon("Token Proyektor")}</RoleRoute>} />
                    </Route>

                    {/* sementara, nanti diganti NotFound */}
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
            </BrowserRouter>
        </>
    );
}

export default App;
