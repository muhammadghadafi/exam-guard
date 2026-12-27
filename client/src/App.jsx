import { lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router";
import Login from "./views/Login";
import BaseLayout from "./views/BaseLayout";
import NotFound from "./views/NotFound";

// halaman lain dimuat saat dibuka saja, supaya HP siswa tidak mengunduh semua kode sekaligus
const Users = lazy(() => import("./views/Users"));
const AddUser = lazy(() => import("./views/AddUser"));
const ImportUsers = lazy(() => import("./views/ImportUsers"));
const EditUser = lazy(() => import("./views/EditUser"));
const Classes = lazy(() => import("./views/Classes"));
const Subjects = lazy(() => import("./views/Subjects"));
const Exams = lazy(() => import("./views/Exams"));
const AddExam = lazy(() => import("./views/AddExam"));
const EditExam = lazy(() => import("./views/EditExam"));
const ExamDetail = lazy(() => import("./views/ExamDetail"));
const AddQuestion = lazy(() => import("./views/AddQuestion"));
const EditQuestion = lazy(() => import("./views/EditQuestion"));
const ImportQuestions = lazy(() => import("./views/ImportQuestions"));
const TokenProjector = lazy(() => import("./views/TokenProjector"));
const StudentExams = lazy(() => import("./views/StudentExams"));
const ExamRoom = lazy(() => import("./views/ExamRoom"));
const Monitor = lazy(() => import("./views/Monitor"));
const Results = lazy(() => import("./views/Results"));
const AttemptDetail = lazy(() => import("./views/AttemptDetail"));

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

function App() {
    return (
        <>
            <BrowserRouter>
                <Routes>
                    <Route path="/" element={<HomeRedirect />} />
                    <Route path="/login" element={<Login />} />

                    <Route element={<BaseLayout />}>
                        {/* Siswa */}
                        <Route path="/student" element={<RoleRoute roles={["Siswa"]}><StudentExams /></RoleRoute>} />

                        {/* Admin & Guru */}
                        <Route path="/exams" element={<RoleRoute roles={["Admin", "Guru"]}><Exams /></RoleRoute>} />
                        <Route path="/exams/add" element={<RoleRoute roles={["Admin", "Guru"]}><AddExam /></RoleRoute>} />
                        <Route path="/exams/:id" element={<RoleRoute roles={["Admin", "Guru"]}><ExamDetail /></RoleRoute>} />
                        <Route path="/exams/:id/edit" element={<RoleRoute roles={["Admin", "Guru"]}><EditExam /></RoleRoute>} />
                        <Route path="/exams/:id/questions/add" element={<RoleRoute roles={["Admin", "Guru"]}><AddQuestion /></RoleRoute>} />
                        <Route path="/exams/:id/questions/import" element={<RoleRoute roles={["Admin", "Guru"]}><ImportQuestions /></RoleRoute>} />
                        <Route path="/exams/:id/questions/:questionId/edit" element={<RoleRoute roles={["Admin", "Guru"]}><EditQuestion /></RoleRoute>} />
                        <Route path="/exams/:id/monitor" element={<RoleRoute roles={["Admin", "Guru"]}><Monitor /></RoleRoute>} />
                        <Route path="/exams/:id/results" element={<RoleRoute roles={["Admin", "Guru"]}><Results /></RoleRoute>} />
                        <Route path="/attempts/:id" element={<RoleRoute roles={["Admin", "Guru"]}><AttemptDetail /></RoleRoute>} />

                        {/* Admin */}
                        <Route path="/users" element={<RoleRoute roles={["Admin"]}><Users /></RoleRoute>} />
                        <Route path="/users/add" element={<RoleRoute roles={["Admin"]}><AddUser /></RoleRoute>} />
                        <Route path="/users/import" element={<RoleRoute roles={["Admin"]}><ImportUsers /></RoleRoute>} />
                        <Route path="/users/:id/edit" element={<RoleRoute roles={["Admin"]}><EditUser /></RoleRoute>} />
                        <Route path="/classes" element={<RoleRoute roles={["Admin"]}><Classes /></RoleRoute>} />
                        <Route path="/subjects" element={<RoleRoute roles={["Admin"]}><Subjects /></RoleRoute>} />
                    </Route>

                    {/* Layar penuh tanpa navbar */}
                    <Route element={<BaseLayout showNavbar={false} />}>
                        <Route path="/student/attempts/:id" element={<RoleRoute roles={["Siswa"]}><ExamRoom /></RoleRoute>} />
                        <Route path="/exams/:id/token" element={<RoleRoute roles={["Admin", "Guru"]}><TokenProjector /></RoleRoute>} />
                    </Route>

                    <Route path="*" element={<NotFound />} />
                </Routes>
            </BrowserRouter>
        </>
    );
}

export default App;
