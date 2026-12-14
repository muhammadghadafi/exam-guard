// Mengunduh file dari response axios (responseType: "blob")
export function downloadFile(response, fallbackName) {
    // nama file diambil dari header server, kalau tidak ada pakai fallbackName
    const disposition = response.headers["content-disposition"] || "";
    const match = disposition.match(/filename="?([^"]+)"?/);
    const fileName = match ? match[1] : fallbackName;

    const url = URL.createObjectURL(response.data);
    const link = document.createElement("a");

    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}
