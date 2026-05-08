/**
 * LLA eContract - Core Interaction Script
 * Hệ thống ký số tập trung LLA-IDAS
 * Khớp với Sequence Diagram Phase 2 (Step 11 - 31)
 */

// --- Cấu hình & Biến toàn cục ---
const scrollParent = document.getElementById('scrollParent');
const pageIndicator = document.getElementById('pageIndicator');
const btnFinalize = document.getElementById('btnFinalize');
const policyCheck = document.getElementById('policyCheck');
const fileInput = document.getElementById('sigUploadInput');
const signatureList = document.getElementById('signatureList');

// --- 1. Quản lý trạng thái & UI (Step 17) ---

/**
 * Kiểm tra xem người dùng đã đủ điều kiện để bấm nút "Ký số tài liệu" chưa
 * Điều kiện: Có ít nhất 1 chữ ký trên PDF AND đã tick đồng ý chính sách
 */
function checkSigningStatus() {
    const hasSignatureOnPDF = document.querySelectorAll('.dropped-signature').length > 0;
    const isPolicyAccepted = policyCheck.checked;

    btnFinalize.disabled = !(hasSignatureOnPDF && isPolicyAccepted);
}

// Lắng nghe sự kiện tick chính sách
policyCheck.addEventListener('change', checkSigningStatus);

/**
 * Cập nhật số trang khi người dùng cuộn tài liệu
 */
scrollParent.addEventListener('scroll', () => {
    const pages = document.querySelectorAll('.pdf-page');
    pages.forEach((page, index) => {
        const rect = page.getBoundingClientRect();
        // Nếu trang đang nằm ở giữa khung nhìn
        if (rect.top < window.innerHeight / 2 && rect.bottom > window.innerHeight / 2) {
            pageIndicator.innerText = `Trang ${index + 1} / 4`;
        }
    });
});


// --- 2. Xử lý Kéo & Thả (Step 16) ---

function allowDrop(ev) {
    ev.preventDefault();
}

function drag(ev) {
    // Lưu nội dung HTML của mẫu chữ ký đang kéo
    ev.dataTransfer.setData("html_content", ev.target.innerHTML);
}

function drop(ev) {
    ev.preventDefault();
    const content = ev.dataTransfer.getData("html_content");

    // Tìm trang PDF mục tiêu (target)
    const targetPage = ev.target.closest('.pdf-page');
    if (!targetPage) return;

    // Tính toán tọa độ tương đối trong trang
    const rect = targetPage.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;

    // Tạo node chữ ký trên tài liệu
    const sigNode = document.createElement("div");
    sigNode.className = "dropped-signature animate__animated animate__fadeIn";
    sigNode.style.left = (x - 70) + "px"; // Căn chỉnh tâm theo con trỏ
    sigNode.style.top = (y - 30) + "px";

    // Thêm nội dung chữ ký và nút xóa (để thay đổi vị trí nếu muốn)
    sigNode.innerHTML = `
        ${content}
        <button class="btn-delete-sig" onclick="this.parentElement.remove(); checkSigningStatus();" title="Xóa chữ ký">×</button>
    `;

    targetPage.appendChild(sigNode);
    checkSigningStatus();
}


// --- 3. Xử lý Ảnh & Chữ ký mới (Standardization) ---

/**
 * Sử dụng Canvas để resize ảnh về kích thước chuẩn chữ ký (Height: 100px)
 */
function resizeSignatureImage(file, maxHeight = 100) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');

                // Giữ nguyên tỉ lệ khung hình
                const ratio = maxHeight / img.height;
                const width = img.width * ratio;

                canvas.width = width;
                canvas.height = maxHeight;

                // Vẽ ảnh đã resize lên canvas
                ctx.drawImage(img, 0, 0, width, maxHeight);

                // Trả về chuỗi Base64 PNG
                resolve(canvas.toDataURL('image/png'));
            };
            img.onerror = reject;
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}

/**
 * Xử lý khi người dùng nhấn "Lưu" trong Modal tạo chữ ký
 */
async function processNewSignature() {
    const password = document.getElementById('sigPassword').value;

    if (!fileInput.files[0] || !password) {
        alert("Vui lòng tải ảnh chữ ký và nhập mật khẩu bảo vệ!");
        return;
    }

    try {
        // Resize ảnh trước khi lưu (Giúp file nhẹ và hiển thị đẹp)
        const resizedBase64 = await resizeSignatureImage(fileInput.files[0], 100);

        const newItem = document.createElement('div');
        newItem.className = 'sig-item mb-3 text-center bg-white shadow-sm';
        newItem.setAttribute('draggable', 'true');
        newItem.setAttribute('ondragstart', 'drag(event)');
        newItem.id = 'sig_' + Date.now();

        newItem.innerHTML = `
            <img src="${resizedBase64}" style="height: 50px; width: auto; object-fit: contain;">
            <div class="mt-1 small text-primary" style="font-size: 10px;">
                <i class="bx bxs-lock-alt"></i> Đã chuẩn hóa & mã hóa
            </div>
        `;

        signatureList.appendChild(newItem);

        // Đóng modal và dọn dẹp Form
        const modalElement = document.getElementById('createSigModal');
        const modalInstance = bootstrap.Modal.getInstance(modalElement);
        modalInstance.hide();

        // Reset inputs
        fileInput.value = '';
        document.getElementById('sigPassword').value = '';
        document.getElementById('sigPreview').classList.add('d-none');

    } catch (error) {
        console.error("Lỗi xử lý ảnh:", error);
        alert("Định dạng ảnh không hỗ trợ.");
    }
}

// Preview ảnh ngay khi chọn file trong Modal
fileInput.onchange = e => {
    const preview = document.getElementById('sigPreview');
    if (e.target.files[0]) {
        preview.src = URL.createObjectURL(e.target.files[0]);
        preview.classList.remove('d-none');
    }
};


// --- 4. Luồng Ký số Bảo mật (Step 21 - 31) ---

/**
 * Mô phỏng quy trình xử lý phía Backend sau khi xác thực OTP
 */
async function handleSigning() {
    const signBtn = document.getElementById('confirmSignBtn');
    const originalText = signBtn.innerText;

    signBtn.disabled = true;
    signBtn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span> Đang băm tài liệu...`;

    try {
        // Bước 21: Visual PDF Masking & Hash Document (SHA-256)
        console.log("Step 21: Preparing Visual PDF & Hashing Document Content...");
        await new Promise(r => setTimeout(r, 1200));

        // Bước 22-27: Gọi e-Sign API và nhận Payload chữ ký số
        signBtn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span> Đang đóng dấu số...`;
        console.log("Step 22: Calling LLA e-Sign API /signatures/execute");
        await new Promise(r => setTimeout(r, 1000));

        // Bước 28-29: Chèn dấu xác thực điện tử và gửi Audit Log về eOffice
        console.log("Step 28: Embedding Electronic Approval Mark into PDF");
        console.log("Step 29: Calling API Update Status & Uploading Audit Log to eOffice Portal");
        await new Promise(r => setTimeout(r, 800));

        // Bước 30-31: Hoàn tất và điều hướng người dùng (Redirect)
        alert("Chúc mừng! Bạn đã hoàn tất ký số tài liệu an toàn.");
        window.location.href = "https://www.google.com/?hl=vi";

    } catch (error) {
        console.error("Signing Error:", error);
        alert("Quá trình ký số thất bại. Vui lòng kiểm tra lại chứng thư số (Step 9c/9d).");
        signBtn.disabled = false;
        signBtn.innerText = originalText;
    }
}

// Tự động focus các ô OTP (UX Improvement)
document.querySelectorAll('.otp-input').forEach((input, index, inputs) => {
    input.addEventListener('keyup', (e) => {
        if (e.key >= 0 && e.key <= 9 && index < inputs.length - 1) inputs[index + 1].focus();
        if (e.key === 'Backspace' && index > 0) inputs[index - 1].focus();
    });
});