const fs = require('fs');
const path = require('path');
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  HeadingLevel,
  WidthType,
  BorderStyle,
  AlignmentType,
  ShadingType,
  Footer,
  Header,
  PageNumber
} = require('../node_modules/docx');

const COLOR_PRIMARY = '1E3A8A';   // Dark blue
const COLOR_SECONDARY = '2563EB'; // Blue
const COLOR_TEXT = '1F2937';      // Dark gray
const COLOR_MUTED = '4B5563';     // Medium gray
const COLOR_BG_LIGHT = 'F3F4F6';  // Light gray table bg
const COLOR_BORDER = 'E5E7EB';    // Subtle border

const defaultFont = 'Calibri';

function createHeading1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 360, after: 120 },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 32, // 16pt
        color: COLOR_PRIMARY,
        font: defaultFont
      })
    ]
  });
}

function createHeading2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 80 },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 26, // 13pt
        color: COLOR_SECONDARY,
        font: defaultFont
      })
    ]
  });
}

function createHeading3(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    spacing: { before: 160, after: 60 },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 22, // 11pt
        color: COLOR_TEXT,
        font: defaultFont
      })
    ]
  });
}

function createParagraph(runs, options = {}) {
  const children = runs.map(r => {
    if (typeof r === 'string') {
      return new TextRun({ text: r, size: 22, color: COLOR_TEXT, font: defaultFont });
    }
    return new TextRun({
      text: r.text,
      bold: !!r.bold,
      italics: !!r.italic,
      size: r.size || 22,
      color: r.color || COLOR_TEXT,
      font: defaultFont
    });
  });

  return new Paragraph({
    spacing: { before: options.before ?? 60, after: options.after ?? 60, line: 276 },
    alignment: options.alignment || AlignmentType.LEFT,
    bullet: options.bullet,
    children
  });
}

function createBulletItem(label, desc) {
  return new Paragraph({
    bullet: { level: 0 },
    spacing: { before: 40, after: 40 },
    children: [
      new TextRun({ text: label + ': ', bold: true, size: 22, color: COLOR_TEXT, font: defaultFont }),
      new TextRun({ text: desc, size: 22, color: COLOR_TEXT, font: defaultFont })
    ]
  });
}

function createCallout(title, text) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.NONE },
      bottom: { style: BorderStyle.NONE },
      right: { style: BorderStyle.NONE },
      left: { style: BorderStyle.SINGLE, size: 24, color: COLOR_SECONDARY }
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { fill: 'EFF6FF', type: ShadingType.CLEAR },
            margins: { top: 120, bottom: 120, left: 180, right: 180 },
            children: [
              new Paragraph({
                spacing: { after: 40 },
                children: [new TextRun({ text: title, bold: true, size: 22, color: COLOR_SECONDARY, font: defaultFont })]
              }),
              new Paragraph({
                children: [new TextRun({ text, size: 21, color: COLOR_MUTED, font: defaultFont })]
              })
            ]
          })
        ]
      })
    ]
  });
}

function createTable(headers, rowsData, colWidths = []) {
  const tableRows = [];

  // Header Row
  tableRows.push(new TableRow({
    tableHeader: true,
    children: headers.map((h, i) => new TableCell({
      width: colWidths[i] ? { size: colWidths[i], type: WidthType.PERCENTAGE } : undefined,
      shading: { fill: COLOR_PRIMARY, type: ShadingType.CLEAR },
      margins: { top: 120, bottom: 120, left: 120, right: 120 },
      children: [
        new Paragraph({
          children: [new TextRun({ text: h, bold: true, size: 21, color: 'FFFFFF', font: defaultFont })]
        })
      ]
    }))
  }));

  // Data Rows
  rowsData.forEach((row, rIdx) => {
    const bg = rIdx % 2 === 1 ? COLOR_BG_LIGHT : 'FFFFFF';
    tableRows.push(new TableRow({
      children: row.map((cellText, i) => new TableCell({
        width: colWidths[i] ? { size: colWidths[i], type: WidthType.PERCENTAGE } : undefined,
        shading: { fill: bg, type: ShadingType.CLEAR },
        margins: { top: 100, bottom: 100, left: 120, right: 120 },
        borders: {
          top: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
          bottom: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
          left: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
          right: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER }
        },
        children: [
          new Paragraph({
            children: [new TextRun({ text: cellText, size: 21, color: COLOR_TEXT, font: defaultFont })]
          })
        ]
      }))
    }));
  });

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: tableRows
  });
}

// -------------------------------------------------------------
// BUILD DOCUMENT 1: SRS_KIEM_KE_GIAO_CA.docx
// -------------------------------------------------------------
async function buildSrsDoc() {
  const doc = new Document({
    sections: [{
      properties: {},
      headers: {
        default: new Header({
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                new TextRun({ text: 'SASCO WMS - TÀI LIỆU ĐẶC TẢ YÊU CẦU PHẦN MỀM (SRS)', size: 18, color: '9CA3AF', font: defaultFont })
              ]
            })
          ]
        })
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                new TextRun({ text: 'Trang ', size: 18, color: '9CA3AF', font: defaultFont }),
                new TextRun({ children: [PageNumber.CURRENT], size: 18, color: '9CA3AF', font: defaultFont }),
                new TextRun({ text: ' / ', size: 18, color: '9CA3AF', font: defaultFont }),
                new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 18, color: '9CA3AF', font: defaultFont })
              ]
            })
          ]
        })
      },
      children: [
        // Title Block
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 200, after: 80 },
          children: [
            new TextRun({ text: 'CÔNG TY CỔ PHẦN DỊCH VỤ HÀNG KHÔNG SÂN BAY TÂN SƠN NHẤT (SASCO)', bold: true, size: 24, color: COLOR_PRIMARY, font: defaultFont })
          ]
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 40, after: 180 },
          children: [
            new TextRun({ text: 'HỆ THỐNG QUẢN LÝ KHO & CỬA HÀNG MIỄN THUẾ (SASCO WMS)', bold: true, size: 20, color: COLOR_SECONDARY, font: defaultFont })
          ]
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 100, after: 40 },
          children: [
            new TextRun({ text: 'TÀI LIỆU ĐẶC TẢ YÊU CẦU PHẦN MỀM (SRS)', bold: true, size: 36, color: COLOR_PRIMARY, font: defaultFont })
          ]
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 40, after: 360 },
          children: [
            new TextRun({ text: 'PHÂN HỆ KIỂM KÊ & GIAO CA BẰNG CÔNG NGHỆ RFID', bold: true, size: 26, color: COLOR_SECONDARY, font: defaultFont })
          ]
        }),

        // 1. Giới thiệu & Mục tiêu
        createHeading1('1. GIỚI THIỆU & MỤC TIÊU HỆ THỐNG'),
        createHeading2('1.1. Bối cảnh nghiệp vụ'),
        createParagraph([
          'Tại hệ thống cửa hàng miễn thuế (Duty Free), phòng chờ thương gia và quầy bán lẻ của SASCO tại Cảng hàng không Quốc tế Tân Sơn Nhất, việc quản lý và kiểm đếm hàng tồn kho theo từng ca làm việc là nghiệp vụ tối quan trọng. Hàng hóa có giá trị cao (rượu ngoại, nước hoa, mỹ phẩm, socola, bánh kẹo cao cấp, đặc sản), đòi hỏi sự chính xác tuyệt đối và tốc độ giao ca nhanh chóng để không làm gián đoạn việc phục vụ hành khách các chuyến bay.'
        ]),
        createHeading2('1.2. Mục tiêu của phân hệ'),
        createParagraph(['Phân hệ Kiểm kê & Giao ca (RFID Inventory Audit & Shift Handover) số hóa toàn diện quy trình kiểm kê và bàn giao ca bằng công nghệ sóng vô tuyến RFID:']),
        createBulletItem('Tốc độ vượt trội', 'Rút ngắn thời gian kiểm đếm từ 30–45 phút xuống dưới 3–5 phút thông qua việc đọc hàng loạt (bulk scan) mã thẻ RFID (EPC) bằng thiết bị cầm tay (Handheld/PDA).'),
        createBulletItem('Chính xác theo đơn chiếc', 'Quản lý hàng hóa tới từng cá thể (item-level serialization), không chỉ kiểm tra số lượng SKU mà định danh chính xác từng sản phẩm thông qua mã EPC duy nhất.'),
        createBulletItem('Minh bạch trách nhiệm', 'Tự động đối chiếu biến động bán hàng POS, nhập/xuất kho phát sinh trong ca; hỗ trợ ký số/xác nhận điện tử hai chiều (Người giao - Người nhận).'),
        createBulletItem('Audit Trail toàn diện', 'Ghi nhận nhật ký sự kiện bất biến (Event Log) cho toàn bộ chu trình phiên giao ca, đảm bảo tính pháp lý và kiểm toán nội bộ.'),

        // 2. Phạm vi & Phân quyền
        createHeading1('2. PHẠM VI HỆ THỐNG & ĐỐI TƯỢNG NGƯỜI DÙNG'),
        createHeading2('2.1. Ma trận phân quyền (Actor & Permission Matrix)'),
        createParagraph(['Hệ thống áp dụng cơ chế kiểm soát truy cập dựa trên vai trò (RBAC) kết hợp phạm vi kho/cửa hàng được phân công:']),
        createTable(
          ['Mã quyền', 'Vai trò áp dụng', 'Mô tả phạm vi quyền hạn'],
          [
            ['audits.read', 'Mọi nhân viên trong ca, Cửa hàng trưởng, Kiểm toán', 'Xem danh sách phiên, tra cứu chi tiết tồn đầu ca, hàng bán, tồn dự kiến, kết quả quét, chênh lệch và xuất báo cáo CSV.'],
            ['audits.write', 'Nhân viên giao ca, Nhân viên nhận ca', 'Tạo mới phiên, khởi tạo lượt quét RFID, ghi nhận dữ liệu EPC quét thực tế, ghi nhận nguyên nhân chênh lệch, đính kèm chứng cứ, lập đề nghị điều chỉnh tồn, xác nhận kiểm đếm, hủy phiên.'],
            ['audits.approve', 'Cửa hàng trưởng, Quản lý kho, Giám sát ca', 'Xem xét, Phê duyệt & Áp dụng hoặc Từ chối các đề nghị điều chỉnh tồn kho phát sinh từ chênh lệch kiểm kê.'],
            ['audits.close', 'Nhân viên giao ca & Nhân viên nhận ca', 'Ký xác nhận vai trò bàn giao của chính mình; chốt căn cứ tồn và đóng phiên kiểm kê.'],
            ['audits.integrate', 'Hệ thống tích hợp (POS, RFID Gate, Background Worker)', 'Đồng bộ dữ liệu hóa đơn bán hàng, phiếu xuất nhập kho tự động vào phiên giao ca.']
          ],
          [20, 25, 55]
        ),
        createHeading2('2.2. Quy tắc giới hạn phạm vi truy cập dữ liệu'),
        createBulletItem('Phạm vi kho', 'Người dùng chỉ được thao tác trên các phiên giao ca thuộc Kho/Cửa hàng mà tài khoản của họ được liên kết (user_warehouses).'),
        createBulletItem('Hợp lệ người nhận', 'Nhân viên nhận ca (receiver_id) bắt buộc phải là người dùng đang hoạt động và đã được gán quyền tại kho tương ứng.'),
        createBulletItem('Đúng người ký nhận', 'Chỉ người được chỉ định là Người giao (giver_id) mới được ký xác nhận vai trò Bên giao; chỉ Người nhận (receiver_id) mới được ký xác nhận vai trò Bên nhận.'),

        // 3. Kiến trúc dữ liệu
        createHeading1('3. KIẾN TRÚC DỮ LIỆU & BẢNG CƠ SỞ DỮ LIỆU'),
        createHeading2('3.1. Danh mục các bảng dữ liệu chuyên biệt (Schema sasco)'),
        createTable(
          ['Tên bảng', 'Mục đích lưu trữ dữ liệu', 'Khóa chính / Khóa ngoại chính'],
          [
            ['inventory_audits', 'Thông tin phiên giao ca, kho, ca làm việc, người giao/nhận, trạng thái, các mốc thời gian chốt', 'id (UUID) / warehouse_id, area_id, shift_id, giver_id, receiver_id'],
            ['inventory_audit_lines', 'Dữ liệu tổng hợp theo SKU trong phiên: tồn đầu, nhập, trả, bán, xuất, điều chỉnh, dự kiến, thực tế, bàn giao', 'id (UUID) / audit_id, sku_id'],
            ['inventory_audit_tags', 'Snapshot đóng băng danh sách mã thẻ EPC tại các mốc: đầu ca (opening), dự kiến (expected), bàn giao (handover)', 'id (UUID) / audit_id, sku_id, tag_id'],
            ['inventory_audit_movements', 'Biến động phát sinh trong ca: hóa đơn bán hàng POS (bucket=sale), phiếu nhập kho, phiếu xuất kho', 'id (UUID) / audit_id, sku_id, source_id'],
            ['inventory_audit_movement_tags', 'Chi tiết mã thẻ EPC cụ thể của từng hóa đơn bán hàng hoặc phiếu điều chuyển', 'id (UUID) / audit_id, movement_snapshot_id, tag_id'],
            ['inventory_audit_scan_runs', 'Quản lý từng lượt quét RFID (lượt 1, quét lại lượt 2...), mã thiết bị cầm tay, trạng thái lượt', 'id (UUID) / audit_id, run_no'],
            ['inventory_audit_scan_reads', 'Từng mã thẻ EPC được đầu đọc RFID ghi nhận trong lượt quét, kèm phân loại (hợp lệ, đã bán, lạ, sai khu vực)', 'id (UUID) / audit_id, run_id, tag_id, sku_id'],
            ['inventory_audit_discrepancies', 'Chênh lệch phát hiện giữa tồn dự kiến và thực tế quét: thiếu (missing), thừa (unexpected), sai khu vực', 'id (UUID) / audit_id, run_id, tag_id, sku_id'],
            ['inventory_audit_evidence', 'Chứng cứ đối soát đính kèm cho chênh lệch: cảnh báo cổng từ RFID Gate, hóa đơn POS, phiếu kho', 'id (UUID) / audit_id, discrepancy_id'],
            ['inventory_audit_adjustments', 'Phiếu đề nghị điều chỉnh tồn kho (+1 hoặc -1) gắn liền với sai lệch kiểm kê', 'id (UUID) / audit_id, discrepancy_id, movement_id'],
            ['inventory_audit_events', 'Nhật ký vết (Audit Trail) lưu trữ bất biến mọi hành động diễn ra trong phiên giao ca', 'id (UUID) / audit_id, created_by']
          ],
          [28, 44, 28]
        ),

        // 4. Đặc tả chi tiết từng màn hình
        createHeading1('4. ĐẶC TẢ CHI TIẾT CÁC MÀN HÌNH CHỨC NĂNG'),

        createHeading2('Màn hình 0: Quản lý phiên giao ca (/inventory-audit/sessions)'),
        createParagraph(['Màn hình đóng vai trò trung tâm khởi tạo và theo dõi lịch sử toàn bộ các phiên kiểm kê giao ca.']),
        createBulletItem('Tạo mới phiên giao ca', 'Hộp thoại cho phép chọn Kho/cửa hàng (*), Phân khu kiểm kê (tùy chọn), Ca làm việc (*), Người nhận ca (*), Ghi chú. Hệ thống tự động snapshot số dư tồn kho và thẻ RFID tại thời điểm tạo.'),
        createBulletItem('Tra cứu lịch sử phiên', 'Bảng hiển thị danh sách phiên kèm bộ lọc tìm kiếm theo từ khóa, lọc theo Kho, lọc theo Trạng thái phiên (Chưa quét, Đang quét, Đang đối chiếu, Đã kiểm đếm, Đã giao ca, Đã hủy).'),
        createBulletItem('Sidebar chi tiết phiên', 'Xem tóm tắt số liệu tổng hợp (Đầu ca, Bán, Dự kiến, Thực tế, Lệch), timeline sự kiện (events), và nút điều hướng nhanh mở luồng kiểm đếm.'),

        createHeading2('Màn hình 1: Tồn đầu ca (/inventory-audit/opening)'),
        createParagraph(['Hiển thị danh mục hàng hóa và danh sách mã thẻ EPC đóng băng tại thời điểm bắt đầu ca.']),
        createBulletItem('Quy tắc xác định tồn đầu', 'Nếu là phiên đầu tiên: Lấy tồn thực tế tại thời điểm khởi tạo phiên. Nếu là phiên tiếp theo: Kế thừa chính xác số tồn bàn giao (handover) của ca trước liền kề.'),
        createBulletItem('Xem chi tiết thẻ RFID', 'Bấm vào bất kỳ dòng SKU nào sẽ mở bảng bên phải hiển thị danh sách mã EPC đóng băng của SKU đó.'),
        createBulletItem('Xuất báo cáo CSV', 'Hỗ trợ xuất file CSV danh mục tồn đầu ca có hỗ trợ tiếng Việt UTF-8 BOM mở bằng Excel.'),

        createHeading2('Màn hình 2: Hàng bán trong ca (/inventory-audit/sales)'),
        createParagraph(['Minh bạch toàn bộ giao dịch bán hàng POS thành công phát sinh trong khoảng thời gian của ca làm việc.']),
        createBulletItem('Dữ liệu hiển thị', 'Mã hóa đơn POS, thời điểm thanh toán thành công, mã SKU, tên hàng, số lượng đã bán, quầy thu ngân, nhân viên thu ngân, nguồn dữ liệu và danh sách mã thẻ EPC cụ thể.'),
        createBulletItem('Quy tắc hạch toán', 'Chỉ các giao dịch đã thanh toán thành công và phát sinh trước mốc chốt kiểm kê mới được tính. Hàng đã bán không còn được tính vào tồn dự kiến.'),

        createHeading2('Màn hình 3: Tồn dự kiến cuối ca (/inventory-audit/expected)'),
        createParagraph(['Xác định số lượng và danh sách mã thẻ EPC chuẩn mực bắt buộc phải còn lại tại quầy trước khi quét thực tế.']),
        createCallout('CÔNG THỨC TÍNH TOÁN TỒN DỰ KIẾN', 'Tồn dự kiến = Tồn đầu ca + Nhập trong ca + Trả lại − Đã bán qua POS − Xuất điều chuyển ± Điều chỉnh đã duyệt'),
        createBulletItem('Đối soát theo cột', 'Bảng hiển thị đầy đủ các cột Đầu ca, Nhập, Trả, Bán, Xuất, Điều chỉnh và Tồn dự kiến (in đậm).'),
        createBulletItem('Xem thẻ EPC dự kiến', 'Bấm vào từng SKU để xem danh sách mã thẻ EPC dự kiến còn lại.'),

        createHeading2('Màn hình 4: Quét tồn thực tế cuối ca (/inventory-audit/scan)'),
        createParagraph(['Thu thập dữ liệu mã thẻ RFID thực tế hiện diện tại quầy/kho bằng thiết bị đọc RFID và phân loại tức thời.']),
        createBulletItem('Khởi tạo lượt quét', 'Bấm "Bắt đầu quét", nhập mã thiết bị (e.g. HANDHELD-01). Phiên chuyển sang trạng thái "Đang quét" (counting).'),
        createBulletItem('Thu thập & Ghi nhận batch EPC', 'Đầu đọc tự động điền hoặc người dùng dán danh sách mã EPC (tối đa 500 mã/lần), bấm "Ghi nhận EPC".'),
        createBulletItem('Tự động phân loại 5 nhóm', 'Hợp lệ (Valid), Đã bán (Sold), Sai khu vực (Wrong Location), EPC lạ (Unknown), Trạng thái không hợp lệ (Invalid Status).'),
        createBulletItem('Chống trùng lặp', 'Quét 1 thẻ nhiều lần chỉ tăng số lần đọc (read_count), không tăng số lượng tồn.'),
        createBulletItem('Hoàn tất quét & Quét lại', 'Nhập số lượng đếm tay kiểm chứng (tùy chọn) và bấm "Hoàn tất quét" để chuyển sang trạng thái "Đang đối chiếu". Cho phép bấm "Quét lại" tạo lượt mới thay thế mà không mất lịch sử.'),

        createHeading2('Màn hình 5: Xử lý sai lệch (/inventory-audit/differences)'),
        createParagraph(['Tự động đối chiếu và giải quyết các trường hợp chênh lệch giữa Tồn dự kiến và Thực tế quét.']),
        createBulletItem('Phát hiện chênh lệch tự động', 'Tự động phân loại: Thiếu (Missing), Ngoài dự kiến (Unexpected), Sai khu vực (Wrong Location).'),
        createBulletItem('Xác nhận nguyên nhân', 'Gán mã lý do (Tem hỏng/rơi rớt, Thất thoát chưa thanh toán, Để quên ở quầy khác...) và ghi chú giải trình.'),
        createBulletItem('Đính kèm chứng cứ', 'Nhập mã đối chiếu từ cổng an ninh RFID Gate, mã hóa đơn POS, mã phiếu nhập.'),
        createBulletItem('Lập đề nghị điều chỉnh tồn', 'Gửi yêu cầu điều chỉnh (+1 hoặc -1) lên Cửa hàng trưởng phê duyệt.'),
        createBulletItem('Phê duyệt điều chỉnh (Quản lý)', 'Bấm "Duyệt & áp dụng" (tự động cập nhật số dư tồn kho, ghi sổ cái ledger và cập nhật thẻ RFID trong 1 transaction) hoặc "Từ chối".'),
        createBulletItem('Xác nhận kết quả kiểm đếm', 'Bấm "Xác nhận kết quả kiểm đếm" để hoàn tất bước đối soát, chuyển phiên sang trạng thái "Đã kiểm đếm" (counted).'),

        createHeading2('Màn hình 6: Chốt tồn & giao ca (/inventory-audit/handover)'),
        createParagraph(['Ký biên bản bàn giao điện tử hai chiều và đóng phiên kiểm kê.']),
        createBulletItem('Ký nhận hai chiều', 'Nhân viên giao ca đăng nhập và bấm "Ký xác nhận (Bên giao)". Nhân viên nhận ca đăng nhập và bấm "Ký xác nhận (Bên nhận)".'),
        createBulletItem('Lựa chọn căn cứ chốt tồn', 'Lựa chọn bàn giao "Theo số dự kiến sổ sách" (system) hoặc "Theo số thực tế kiểm đếm" (adjusted_actual).'),
        createBulletItem('Hoàn tất & Đóng phiên giao ca', 'Bấm "Hoàn tất & Đóng phiên giao ca". Hệ thống chuyển trạng thái sang "Đã giao ca" (closed), khóa vĩnh viễn không cho sửa.'),
        createBulletItem('Xuất biên bản bàn giao', 'Xuất file CSV biên bản giao nhận có đầy đủ chữ ký điện tử, mốc thời gian và chi tiết từng SKU.'),

        // 5. Máy trạng thái
        createHeading1('5. MÁY TRẠNG THÁI & QUY TẮC CHUYỂN TRẠNG THÁI'),
        createTable(
          ['Trạng thái trong DB', 'Nhãn hiển thị trên UI', 'Màu sắc', 'Ý nghĩa & Điều kiện chuyển đổi'],
          [
            ['draft', 'Chưa quét', 'Xám (Neutral)', 'Phiên vừa tạo mới, chưa bắt đầu lượt quét nào.'],
            ['counting', 'Đang quét', 'Xanh dương (Brand)', 'Được kích hoạt khi bấm "Bắt đầu quét" tại màn Quét thực tế.'],
            ['reconciling', 'Đang đối chiếu', 'Vàng cam (Warning)', 'Được kích hoạt khi bấm "Hoàn tất quét", hệ thống tạo danh sách chênh lệch.'],
            ['counted', 'Đã kiểm đếm', 'Xanh dương (Brand)', 'Được kích hoạt khi bấm "Xác nhận kết quả kiểm đếm" sau khi đã xử lý hết chênh lệch.'],
            ['closed', 'Đã giao ca', 'Xanh lá (Success)', 'Được kích hoạt khi cả 2 bên đã ký nhận và bấm "Hoàn tất & Đóng phiên giao ca".'],
            ['cancelled', 'Đã hủy', 'Đỏ (Danger)', 'Được kích hoạt khi bấm "Hủy phiên" (chỉ khi phiên chưa áp dụng điều chỉnh kho).']
          ],
          [20, 22, 18, 40]
        ),

        // 6. Yêu cầu phi chức năng
        createHeading1('6. YÊU CẦU PHI CHỨC NĂNG & AN TOÀN DỮ LIỆU'),
        createBulletItem('Hiệu năng xử lý theo lô', 'Xử lý tối đa 500 mã EPC/lần gửi từ thiết bị cầm tay với độ trễ phản hồi API dưới 1 giây.'),
        createBulletItem('Toàn vẹn dữ liệu (Data Integrity)', 'Sử dụng cấp độ cô lập Repeatable Read và transaction ACID. Không cho phép hủy hoặc quét lại sau khi điều chỉnh tồn kho đã được áp dụng vào sổ cái.'),
        createBulletItem('Bảo mật & Giám sát', '100% API bảo vệ qua SessionGuard và OriginGuard. Toàn bộ hành động đều được lưu vết chi tiết tại bảng inventory_audit_events.')
      ]
    }]
  });

  const buffer = await Packer.toBuffer(doc);
  fs.writeFileSync('d:/sasco/docs/SRS_KIEM_KE_GIAO_CA.docx', buffer);
  console.log('Successfully generated docs/SRS_KIEM_KE_GIAO_CA.docx');
}

// -------------------------------------------------------------
// BUILD DOCUMENT 2: HUONG_DAN_SU_DUNG_KIEM_KE_GIAO_CA.docx
// -------------------------------------------------------------
async function buildUserGuideDoc() {
  const doc = new Document({
    sections: [{
      properties: {},
      headers: {
        default: new Header({
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                new TextRun({ text: 'SASCO WMS - TÀI LIỆU HƯỚNG DẪN SỬ DỤNG PHÂN HỆ KIỂM KÊ & GIAO CA RFID', size: 18, color: '9CA3AF', font: defaultFont })
              ]
            })
          ]
        })
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                new TextRun({ text: 'Trang ', size: 18, color: '9CA3AF', font: defaultFont }),
                new TextRun({ children: [PageNumber.CURRENT], size: 18, color: '9CA3AF', font: defaultFont }),
                new TextRun({ text: ' / ', size: 18, color: '9CA3AF', font: defaultFont }),
                new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 18, color: '9CA3AF', font: defaultFont })
              ]
            })
          ]
        })
      },
      children: [
        // Title Block
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 200, after: 80 },
          children: [
            new TextRun({ text: 'CÔNG TY CỔ PHẦN DỊCH VỤ HÀNG KHÔNG SÂN BAY TÂN SƠN NHẤT (SASCO)', bold: true, size: 24, color: COLOR_PRIMARY, font: defaultFont })
          ]
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 40, after: 180 },
          children: [
            new TextRun({ text: 'HỆ THỐNG QUẢN LÝ KHO & CỬA HÀNG MIỄN THUẾ (SASCO WMS)', bold: true, size: 20, color: COLOR_SECONDARY, font: defaultFont })
          ]
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 100, after: 40 },
          children: [
            new TextRun({ text: 'TÀI LIỆU HƯỚNG DẪN SỬ DỤNG', bold: true, size: 36, color: COLOR_PRIMARY, font: defaultFont })
          ]
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 40, after: 360 },
          children: [
            new TextRun({ text: 'QUY TRÌNH KIỂM KÊ & GIAO NHẬN CA BẰNG THIẾT BỊ RFID', bold: true, size: 26, color: COLOR_SECONDARY, font: defaultFont })
          ]
        }),

        // 1. Chuẩn bị
        createHeading1('1. TỔNG QUAN & CHUẨN BỊ BAN ĐẦU'),
        createParagraph([
          'Phân hệ Kiểm kê & Giao ca giúp nhân viên ca trước và ca sau bàn giao hàng hóa nhanh chóng, minh bạch và chính xác bằng cách quét hàng loạt thẻ RFID gắn trên từng sản phẩm.'
        ]),
        createHeading2('1.1. Yêu cầu thiết bị & tài khoản'),
        createBulletItem('Thiết bị', 'Máy tính/máy tính bảng hoặc thiết bị cầm tay RFID (Handheld/PDA) có kết nối mạng nội bộ SASCO.'),
        createBulletItem('Tài khoản người dùng', 'Đã được cấp quyền truy cập vào phân hệ kiểm kê (audits.read, audits.write, audits.close) và đã được liên kết với Kho/Cửa hàng làm việc.'),
        createHeading2('1.2. Chuẩn bị dữ liệu danh mục (Thực hiện trước ca)'),
        createBulletItem('Ca làm việc', 'Đảm bảo ca làm việc (Ca 1, Ca 2, Ca 3...) đã được tạo tại menu Quản lý > Ca làm việc (/shifts).'),
        createBulletItem('Khu vực kiểm kê', 'Nếu cửa hàng chia theo quầy (ví dụ: Quầy Bánh kẹo, Quầy Rượu, Quầy Nước hoa...), hãy tạo các khu vực này tại menu Quản lý > Kho/cửa hàng (/warehouses).'),
        createBulletItem('Phân khu RFID', 'Tại menu Nghiệp vụ > RFID (/rfid), sử dụng tính năng "Phân khu RFID" để định vị các mã thẻ đang nằm tại quầy/khu vực tương ứng.'),

        // 2. Quy trình 7 bước
        createHeading1('2. QUY TRÌNH 7 BƯỚC THỰC HIỆN GIAO CA'),

        createHeading2('BƯỚC 1: TẠO MỚI PHIÊN GIAO CA'),
        createParagraph(['Truy cập: Menu Kiểm kê & Giao ca > Quản lý phiên giao ca (/inventory-audit/sessions).']),
        createBulletItem('Thao tác 1', 'Bấm nút màu xanh "+ Tạo phiên giao ca" ở góc trên bên phải màn hình.'),
        createBulletItem('Thao tác 2', 'Điền các thông tin trong hộp thoại: Kho / Cửa hàng (*), Phân khu kiểm kê (tùy chọn), Ca làm việc (*), Người nhận ca (*), Ghi chú bàn giao.'),
        createBulletItem('Thao tác 3', 'Bấm "Lưu". Hệ thống sẽ tạo phiên với mã số duy nhất (ví dụ: KK-20261113-71A1FDAE) và tự động chuyển trạng thái thành "Chưa quét".'),

        createHeading2('BƯỚC 2: TRA CỨU TỒN ĐẦU CA & HÀNG BÁN TRONG CA'),
        createParagraph(['Sau khi tạo phiên, thanh menu bên trái sẽ tự động lưu phiên này (tham số ?auditId=... trên thanh địa chỉ):']),
        createBulletItem('Xem Tồn đầu ca (/inventory-audit/opening)', 'Màn hình hiển thị danh sách các SKU được bàn giao vào đầu ca. Bấm vào bất kỳ dòng hàng nào để xem chi tiết danh sách mã thẻ RFID (EPC) tương ứng ở bảng bên phải. Bấm "Xuất danh sách" để tải file CSV.'),
        createBulletItem('Xem Hàng bán trong ca (/inventory-audit/sales)', 'Màn hình tự động tổng hợp các hóa đơn bán hàng thành công qua POS trong ca: Số hóa đơn, giờ thanh toán, quầy thu ngân, nhân viên thu ngân và các mã thẻ EPC cụ thể đã xuất bán.'),

        createHeading2('BƯỚC 3: XEM TỒN DỰ KIẾN CUỐI CA (/inventory-audit/expected)'),
        createParagraph(['Nắm được chính xác số lượng hàng hóa bắt buộc phải còn lại tại quầy trước khi bắt đầu quét:']),
        createCallout('CÔNG THỨC TÍNH TOÁN', 'Tồn dự kiến = Tồn đầu ca − Đã bán qua POS + Nhập/Trả − Xuất điều chuyển'),
        createParagraph(['Cột "Tồn dự kiến" được in đậm trên bảng dữ liệu để nhân viên dễ dàng đối chiếu số lượng.']),

        createHeading2('BƯỚC 4: QUÉT TỒN THỰC TẾ CUỐI CA BẰNG THIẾT BỊ RFID (/inventory-audit/scan)'),
        createParagraph(['Đây là bước quan trọng nhất để thu thập số lượng thực tế:']),
        createBulletItem('1. Bắt đầu quét', 'Bấm nút "Bắt đầu quét", nhập mã thiết bị cầm tay (mặc định e.g. HANDHELD-01). Phiên chuyển sang trạng thái "Đang quét".'),
        createBulletItem('2. Ghi nhận mã thẻ RFID', 'Dùng đầu đọc RFID quét quanh các kệ hàng và quầy trưng bày, hoặc dán danh sách mã thẻ vào ô nhập liệu (tối đa 500 mã/lần), bấm "Ghi nhận EPC".'),
        createBulletItem('3. Phân loại màu sắc', 'Màu xanh lá (Hợp lệ); Màu đỏ (EPC lạ); Màu cam (Sai khu vực); Màu xám (Đã bán qua POS nhưng tem còn tại quầy - cần thu hồi tem ngay).'),
        createBulletItem('4. Hoàn tất lượt quét', 'Nhập số lượng đếm tay kiểm chứng (tùy chọn) và bấm "Hoàn tất quét". Phiên chuyển trạng thái sang "Đang đối chiếu".'),
        createCallout('MẸO QUÉT LẠI (RE-SCAN)', 'Nếu trong quá trình quét phát hiện góc kệ bị sót hoặc thiết bị bị mất kết nối, bạn có thể bấm nút "Quét lại" để bắt đầu lượt quét mới. Kết quả lượt mới sẽ thay thế cho lượt cũ mà không làm mất lịch sử các lần quét trước.'),

        createHeading2('BƯỚC 5: XỬ LÝ SAI LỆCH & LẬP ĐỀ NGHỊ ĐIỀU CHỈNH (/inventory-audit/differences)'),
        createParagraph(['Màn hình này tự động liệt kê các mã thẻ EPC bị lệch giữa số dự kiến và số quét thực tế:']),
        createBulletItem('Phân loại chênh lệch', 'Thiếu (Missing - sổ sách có nhưng quét không thấy); Ngoài dự kiến (Unexpected - quét thấy nhưng sổ sách không có); Sai khu vực (Wrong Location).'),
        createBulletItem('Xác nhận nguyên nhân', 'Bấm nút "Xác nhận nguyên nhân" tại từng mã thẻ, chọn mã lý do phù hợp (Tem hỏng/rơi rớt, Thất thoát, Bỏ quên quầy khác...) và nhập giải trình.'),
        createBulletItem('Đính kèm chứng cứ', 'Bấm nút "Chứng cứ" để nhập mã biên bản cảnh báo cổng từ RFID Gate hoặc số hóa đơn POS liên quan.'),
        createBulletItem('Đề nghị điều chỉnh', 'Đối với các mặt hàng xác định mất/hỏng hoặc thừa thực tế, bấm "Đề nghị điều chỉnh" để gửi yêu cầu lên Cửa hàng trưởng phê duyệt.'),
        createBulletItem('Xác nhận kết quả kiểm đếm', 'Sau khi tất cả các dòng chênh lệch đã được giải trình hoặc đề nghị điều chỉnh, bấm "Xác nhận kết quả kiểm đếm". Phiên chuyển trạng thái thành "Đã kiểm đếm".'),

        createHeading2('BƯỚC 6: PHÊ DUYỆT ĐIỀU CHỈNH (DÀNH CHO QUẢN LÝ / CỬA HÀNG TRƯỞNG)'),
        createParagraph(['Cửa hàng trưởng hoặc người có quyền audits.approve truy cập màn hình Xử lý sai lệch:']),
        createBulletItem('Duyệt & Áp dụng', 'Bấm nút "Duyệt & áp dụng". Hệ thống tự động ghi sổ biến động kho, trừ/cộng tồn kho và cập nhật trạng thái thẻ RFID ngay lập tức trong cơ sở dữ liệu.'),
        createBulletItem('Từ chối', 'Bấm nút "Từ chối" nếu lý do giải trình của nhân viên chưa thỏa đáng.'),

        createHeading2('BƯỚC 7: KÝ BIÊN BẢN GIAO CA & ĐÓNG PHIÊN (/inventory-audit/handover)'),
        createBulletItem('1. Xem bảng tổng hợp số liệu', 'Xem tổng số tồn đầu ca, đã bán, dự kiến, thực tế kiểm đếm, số lượng lệch và số lượng sau điều chỉnh.'),
        createBulletItem('2. Ký biên bản điện tử', 'Nhân viên giao ca đăng nhập tài khoản của mình, bấm "Ký xác nhận (Bên giao)". Nhân viên nhận ca đăng nhập tài khoản của mình, bấm "Ký xác nhận (Bên nhận)".'),
        createBulletItem('3. Chọn căn cứ chốt tồn', 'Chọn "Theo số dự kiến hệ thống" (system) hoặc "Theo số thực tế kiểm đếm" (adjusted_actual).'),
        createBulletItem('4. Đóng phiên', 'Bấm "Hoàn tất & Đóng phiên giao ca". Phiên chuyển trạng thái "Đã giao ca" (closed). Toàn bộ số liệu được đóng băng vĩnh viễn và trở thành Tồn đầu ca cho phiên tiếp theo.'),
        createBulletItem('5. Xuất biên bản', 'Bấm nút "Xuất biên bản" để tải file CSV lưu trữ hồ sơ ca làm việc.'),

        // 3. FAQ
        createHeading1('3. CÁC TÌNH HUỐNG THƯỜNG GẶP & CÁCH XỬ LÝ (FAQ)'),
        createHeading2('1. Tại sao hệ thống báo "Chưa có hàng hóa phù hợp trong phiên này"?'),
        createParagraph(['Nguyên nhân: Các thẻ RFID tại quầy chưa được phân bổ vị trí vào quầy đó, hoặc kho này chưa có hàng hóa tồn.']),
        createParagraph(['Cách xử lý: Vào menu Nghiệp vụ > RFID, chọn các thẻ RFID và bấm nút "Phân khu RFID" để gán thẻ vào đúng quầy kiểm kê của bạn.']),

        createHeading2('2. Quét phát hiện mã thẻ báo "Đã bán"?'),
        createParagraph(['Nguyên nhân: Khách hàng đã thanh toán tại quầy thu ngân POS, nhưng nhân viên thu ngân hoặc nhân viên phục vụ chưa thu hồi tem / để sót hàng hóa tại quầy.']),
        createParagraph(['Cách xử lý: Thu hồi sản phẩm hoặc kiểm tra lại với thu ngân ca đó. Hệ thống tự động không cộng dồn thẻ này vào số tồn thực tế.']),

        createHeading2('3. Có thể Hủy phiên giao ca được không?'),
        createParagraph(['Được phép: Bấm nút "Hủy phiên" ở góc trên bên phải khi phiên ở trạng thái Chưa quét, Đang quét hoặc Đang đối chiếu.']),
        createParagraph(['Không được phép: Khi phiên đã có đề nghị điều chỉnh kho được Quản lý duyệt và áp dụng, hệ thống sẽ khóa nút Hủy nhằm bảo vệ tính toàn vẹn của sổ cái kế toán kho. Lúc này bắt buộc phải hoàn tất quy trình giao ca.']),

        createHeading2('4. Đang quét thì súng đọc RFID bị hết pin hoặc mất mạng?'),
        createParagraph(['Dữ liệu các đợt đã bấm "Ghi nhận EPC" vẫn được lưu an toàn trên máy chủ.']),
        createParagraph(['Sau khi sạc pin hoặc đổi thiết bị, bạn chỉ cần mở lại màn hình Quét, bấm "Quét lại" hoặc tiếp tục quét các đợt tiếp theo.'])
      ]
    }]
  });

  const buffer = await Packer.toBuffer(doc);
  fs.writeFileSync('d:/sasco/docs/HUONG_DAN_SU_DUNG_KIEM_KE_GIAO_CA.docx', buffer);
  console.log('Successfully generated docs/HUONG_DAN_SU_DUNG_KIEM_KE_GIAO_CA.docx');
}

async function run() {
  await buildSrsDoc();
  await buildUserGuideDoc();
}

run().catch(console.error);

