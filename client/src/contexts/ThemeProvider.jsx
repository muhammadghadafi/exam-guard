import { useEffect, useState } from "react";
import { themeContext } from "./initialContext";

export default function ThemeProvider({ children }) {
    const [currentTheme, setCurrentTheme] = useState(localStorage.getItem("theme") || "light");

    // Simpan pilihan tema supaya tetap sama saat halaman dibuka lagi
    useEffect(() => {
        localStorage.setItem("theme", currentTheme);
    }, [currentTheme]);

    return (
        <>
            <themeContext.Provider value={{ currentTheme, setCurrentTheme }}>
                {children}
            </themeContext.Provider>
        </>
    );
}
