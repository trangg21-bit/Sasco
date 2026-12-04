#include <windows.h>
#include <oleauto.h>
#include <node_api.h>
#include <string>
#include <vector>

#include "VideoOCR.h"
#include "rfidDLLDef.h"

namespace {
// Vendor callbacks can run on SDK threads. Copy the BSTR while it is valid
// and return without waiting for Node's event loop or calling back into the SDK.
constexpr unsigned kMrzCapacity = 256;
enum Event { Mrz = 1, BadDecode = 2, ProcessingComplete = 4 };
SRWLOCK eventLock = SRWLOCK_INIT;
unsigned events = 0;
WCHAR mrz[kMrzCapacity] = {};
std::vector<unsigned char> portraitImage;
int portraitFormat = 0;
bool capturing = false;
HMODULE sdk = nullptr;
DLL_DIRECTORY_COOKIE sdkDirectory = nullptr;
bool initialised = false;

decltype(&voInitialiseReader) initialise;
decltype(&voRegisterMrzCallback) registerMrz;
decltype(&voRegisterStatusCallback) registerStatus;
decltype(&voSetMRZValidation) setValidation;
decltype(&voSetSounder) setSounder;
decltype(&voSetAirportMode) setAirportMode;
decltype(&voQueryReaderState) queryState;
decltype(&voStartRead) startRead;
decltype(&voStopRead) stopRead;
decltype(&voSounderDirect) beep;
decltype(&voTerminate) terminate;
decltype(&voSetAutomaticRFIDAccess) setAutomaticRfid = nullptr;
decltype(&voSetDataGroupsRequired) setDataGroupsRequired = nullptr;
decltype(&voGetADDDateOfIssue) getAddDateOfIssue = nullptr;
decltype(&voRegisterMultipleRFIDImageCallback) registerMultipleRfidImage = nullptr;
decltype(&voRegisterRFIDImageFormats) registerRfidImageFormats = nullptr;

void __stdcall OnMrz(LPVOID, VIDEOOCRMRZDATA* data) {
    AcquireSRWLockExclusive(&eventLock);
    if (capturing) {
        const UINT length = data ? SysStringLen(data->RawMRZ) : 0;
        mrz[0] = 0;
        if (length && length < kMrzCapacity) {
            CopyMemory(mrz, data->RawMRZ, length * sizeof(WCHAR));
            mrz[length] = 0;
        }
        events |= Event::Mrz;
    }
    ReleaseSRWLockExclusive(&eventLock);
}

void __stdcall OnStatus(LPVOID, int status) {
    if (status != VO_PROCESSING_COMPLETE && status != VO_MRZDECODE_FAILED) return;
    AcquireSRWLockExclusive(&eventLock);
    if (capturing)
        events |= status == VO_PROCESSING_COMPLETE ? Event::ProcessingComplete : Event::BadDecode;
    ReleaseSRWLockExclusive(&eventLock);
}

void __stdcall OnRfidImage(LPVOID, int, unsigned char* imageData, int imageSize, int imageFormat) {
    if (!imageData || imageSize <= 0 || imageSize > 4 * 1024 * 1024) return;
    AcquireSRWLockExclusive(&eventLock);
    if (capturing) {
        portraitImage.assign(imageData, imageData + imageSize);
        portraitFormat = imageFormat;
    }
    ReleaseSRWLockExclusive(&eventLock);
}

void PumpMessages() {
    MSG message;
    while (PeekMessageW(&message, nullptr, 0, 0, PM_REMOVE)) {
        TranslateMessage(&message);
        DispatchMessageW(&message);
    }
}

void SetCapturing(bool active) {
    AcquireSRWLockExclusive(&eventLock);
    capturing = active;
    events = 0;
    SecureZeroMemory(mrz, sizeof(mrz));
    portraitImage.clear();
    portraitFormat = 0;
    ReleaseSRWLockExclusive(&eventLock);
}

void Close() {
    if (!sdk) return;
    if (initialised) terminate();
    initialised = false;
    SetCapturing(false);
    FreeLibrary(sdk);
    sdk = nullptr;
    RemoveDllDirectory(sdkDirectory);
    CoUninitialize();
}

napi_value Boolean(napi_env env, bool ok) {
    napi_value result;
    napi_get_boolean(env, ok, &result);
    return result;
}

napi_value OpenSdk(napi_env env, napi_callback_info info) {
    if (sdk) return Boolean(env, true);
    size_t argc = 1, length = 0;
    napi_value arg;
    napi_get_cb_info(env, info, &argc, &arg, nullptr, nullptr);
    if (!argc || napi_get_value_string_utf16(env, arg, nullptr, 0, &length) != napi_ok)
        return Boolean(env, false);
    std::u16string path(length + 1, 0);
    napi_get_value_string_utf16(env, arg, &path[0], path.size(), &length);
    const std::wstring directory(path.begin(), path.begin() + length);

    if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED))) return Boolean(env, false);
    sdkDirectory = AddDllDirectory(directory.c_str());
    if (sdkDirectory && SetDefaultDllDirectories(LOAD_LIBRARY_SEARCH_DEFAULT_DIRS)) {
        const auto libraryPath = directory + L"\\VideoOCR.dll";
        sdk = LoadLibraryExW(libraryPath.c_str(), nullptr, LOAD_LIBRARY_SEARCH_DEFAULT_DIRS);
    }
    if (!sdk) {
        if (sdkDirectory) RemoveDllDirectory(sdkDirectory);
        CoUninitialize();
        return Boolean(env, false);
    }

#define LOAD(target, name) \
    target = reinterpret_cast<decltype(target)>(GetProcAddress(sdk, #name)); \
    if (!target) { Close(); return Boolean(env, false); }
    LOAD(initialise, voInitialiseReader)
    LOAD(registerMrz, voRegisterMrzCallback)
    LOAD(registerStatus, voRegisterStatusCallback)
    LOAD(setValidation, voSetMRZValidation)
    LOAD(setSounder, voSetSounder)
    LOAD(setAirportMode, voSetAirportMode)
    LOAD(queryState, voQueryReaderState)
    LOAD(startRead, voStartRead)
    LOAD(stopRead, voStopRead)
    LOAD(beep, voSounderDirect)
    LOAD(terminate, voTerminate)
#undef LOAD
    setAutomaticRfid = reinterpret_cast<decltype(setAutomaticRfid)>(GetProcAddress(sdk, "voSetAutomaticRFIDAccess"));
    setDataGroupsRequired = reinterpret_cast<decltype(setDataGroupsRequired)>(GetProcAddress(sdk, "voSetDataGroupsRequired"));
    getAddDateOfIssue = reinterpret_cast<decltype(getAddDateOfIssue)>(GetProcAddress(sdk, "voGetADDDateOfIssue"));
    registerMultipleRfidImage = reinterpret_cast<decltype(registerMultipleRfidImage)>(GetProcAddress(sdk, "voRegisterMultipleRFIDImageCallback"));
    registerRfidImageFormats = reinterpret_cast<decltype(registerRfidImageFormats)>(GetProcAddress(sdk, "voRegisterRFIDImageFormats"));
    return Boolean(env, true);
}

napi_value Initialise(napi_env env, napi_callback_info) {
    if (initialised) return Boolean(env, true);
    if (!sdk || !initialise(TRUE, FALSE, FALSE, TRUE, TRUE)) return Boolean(env, false);
    if (!registerMrz(OnMrz, nullptr)) {
        terminate();
        return Boolean(env, false);
    }
    registerStatus(OnStatus, nullptr);
    if (registerRfidImageFormats) registerRfidImageFormats(JPG_FORMAT | PNG_FORMAT);
    if (registerMultipleRfidImage) registerMultipleRfidImage(OnRfidImage, nullptr);
    setValidation(TRUE);
    if (setAutomaticRfid) setAutomaticRfid(TRUE);
    if (setDataGroupsRequired) setDataGroupsRequired(0x0001 | 0x0002 | 0x0400 | 0x0800);
    initialised = true;
    return Boolean(env, true);
}

napi_value IsPresent(napi_env env, napi_callback_info) {
    PumpMessages();
    VIDEOOCRSTATUS state = {};
    return Boolean(env, initialised && queryState(&state) && state.CameraPresent);
}

napi_value Start(napi_env env, napi_callback_info) {
    if (!initialised) return Boolean(env, false);
    setSounder(FALSE);
    setAirportMode(TRUE);
    SetCapturing(true);
    const bool started = startRead();
    if (!started) SetCapturing(false);
    return Boolean(env, started);
}

napi_value Poll(napi_env env, napi_callback_info info) {
    size_t argc = 1, length = 0;
    napi_value arg, result;
    void* output = nullptr;
    napi_get_cb_info(env, info, &argc, &arg, nullptr, nullptr);
    if (!argc || napi_get_buffer_info(env, arg, &output, &length) != napi_ok || length != sizeof(mrz)) {
        napi_throw_type_error(env, nullptr, "Invalid MRZ buffer");
        return nullptr;
    }
    PumpMessages();
    AcquireSRWLockExclusive(&eventLock);
    if (events & Event::Mrz) CopyMemory(output, mrz, sizeof(mrz));
    const unsigned currentEvents = events;
    events = 0;
    SecureZeroMemory(mrz, sizeof(mrz));
    ReleaseSRWLockExclusive(&eventLock);
    napi_create_uint32(env, currentEvents, &result);
    return result;
}

napi_value Beep(napi_env env, napi_callback_info info) {
    size_t argc = 1;
    napi_value arg;
    uint32_t tone;
    napi_get_cb_info(env, info, &argc, &arg, nullptr, nullptr);
    return Boolean(env, initialised && argc &&
        napi_get_value_uint32(env, arg, &tone) == napi_ok && beep(static_cast<UCHAR>(tone)));
}

napi_value GetIssueDate(napi_env env, napi_callback_info) {
    napi_value result;
    if (!initialised || !getAddDateOfIssue) {
        napi_get_null(env, &result);
        return result;
    }
    const char* raw = getAddDateOfIssue();
    if (!raw || !raw[0]) {
        napi_get_null(env, &result);
        return result;
    }
    napi_create_string_utf8(env, raw, NAPI_AUTO_LENGTH, &result);
    return result;
}

napi_value GetPortraitImage(napi_env env, napi_callback_info) {
    napi_value nullResult;
    napi_get_null(env, &nullResult);
    if (!initialised) return nullResult;
    std::vector<unsigned char> copy;
    int format = 0;
    AcquireSRWLockExclusive(&eventLock);
    copy = portraitImage;
    format = portraitFormat;
    ReleaseSRWLockExclusive(&eventLock);
    if (copy.empty()) return nullResult;
    const char* mime = format == PNG_FORMAT ? "image/png" : format == BMP_FORMAT ? "image/bmp" : "image/jpeg";
    napi_value obj, mimeVal, bufVal;
    void* bufData = nullptr;
    napi_create_object(env, &obj);
    napi_create_string_utf8(env, mime, NAPI_AUTO_LENGTH, &mimeVal);
    napi_create_buffer_copy(env, copy.size(), copy.data(), &bufData, &bufVal);
    napi_set_named_property(env, obj, "mimeType", mimeVal);
    napi_set_named_property(env, obj, "data", bufVal);
    return obj;
}

napi_value GetChipDetails(napi_env env, napi_callback_info) {
    napi_value obj;
    napi_create_object(env, &obj);
    if (!initialised || !sdk) return obj;

    auto setStr = [&](const char* key, const char* fnName) {
        using Fn = char* (__stdcall*)();
        auto fn = reinterpret_cast<Fn>(GetProcAddress(sdk, fnName));
        if (!fn) return;
        const char* val = fn();
        if (!val || !val[0]) return;
        napi_value v;
        napi_create_string_utf8(env, val, NAPI_AUTO_LENGTH, &v);
        napi_set_named_property(env, obj, key, v);
    };
    auto setInt = [&](const char* key, const char* fnName) {
        using Fn = int (__stdcall*)();
        auto fn = reinterpret_cast<Fn>(GetProcAddress(sdk, fnName));
        if (!fn) return;
        napi_value v;
        napi_create_int32(env, fn(), &v);
        napi_set_named_property(env, obj, key, v);
    };
    auto setBool = [&](const char* key, const char* fnName) {
        using Fn = bool (__stdcall*)();
        auto fn = reinterpret_cast<Fn>(GetProcAddress(sdk, fnName));
        if (!fn) return;
        napi_value v;
        napi_get_boolean(env, fn(), &v);
        napi_set_named_property(env, obj, key, v);
    };

    setStr("issuingAuthority", "voGetADDIssuingAuthority");
    setStr("dateOfIssue", "voGetADDDateOfIssue");
    setStr("endorsements", "voGetADDEndorsements");
    setStr("taxExitRequirements", "voGetADDTaxExitRequirements");
    setStr("personalizationTime", "voGetADDPersonalizationTime");
    setStr("personalizationSerial", "voGetADDSerialNumberOfPersonalizationSystem");

    setStr("fullName", "voGetAPDFullName");
    setStr("personalNumber", "voGetAPDPersonalNumber");
    setStr("dateOfBirth", "voGetAPDDateOfBirth");
    setStr("placeOfBirth", "voGetAPDPlaceOfBirth");
    setStr("permanentAddress", "voGetAPDPermanentAddress");
    setStr("telephoneNumber", "voGetAPDTelephoneNumber");
    setStr("profession", "voGetAPDProfession");
    setStr("title", "voGetAPDTitle");
    setStr("personalSummary", "voGetAPDPersonalSummary");
    setStr("tdNumbers", "voGetAPDTdNumbers");
    setStr("custodyInformation", "voGetAPDCustodyInformation");

    setBool("chipStatus", "voGetDocumentChipStatus");
    setInt("mrzValidity", "voGetMrzValidity");
    setInt("csCertValidity", "voGetCSCertificateValidity");
    setInt("dsCertValidity", "voGetDSCertificateValidity");
    setInt("dataGroupCount", "voGetNumberOfDataGroups");
    return obj;
}

napi_value Stop(napi_env env, napi_callback_info) {
    SetCapturing(false);
    return Boolean(env, initialised && stopRead());
}

napi_value Shutdown(napi_env env, napi_callback_info) {
    Close();
    return Boolean(env, true);
}

napi_value Register(napi_env env, napi_value exports) {
    const napi_property_descriptor methods[] = {
        { "open", nullptr, OpenSdk }, { "initialise", nullptr, Initialise },
        { "isPresent", nullptr, IsPresent }, { "start", nullptr, Start },
        { "poll", nullptr, Poll }, { "beep", nullptr, Beep },
        { "getIssueDate", nullptr, GetIssueDate },
        { "getPortraitImage", nullptr, GetPortraitImage },
        { "getChipDetails", nullptr, GetChipDetails },
        { "stop", nullptr, Stop }, { "close", nullptr, Shutdown },
    };
    napi_define_properties(env, exports, ARRAYSIZE(methods), methods);
    return exports;
}
}

NAPI_MODULE(NODE_GYP_MODULE_NAME, Register)
