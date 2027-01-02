import SwiftUI

// Sign-in screen: phone number -> OTP -> verify, against
// POST /api/v1/auth/otp/request and POST /api/v1/auth/otp/verify.
//
// When the API runs with KUTHURI_DEV_OTP=1, the OTP request response includes
// a dev_code field which is shown to simplify development sign-in.
struct LoginView: View {
    @EnvironmentObject var session: AppSession
    @State private var phone = ""
    @State private var code = ""
    @State private var name = ""
    @State private var step: Step = .phone
    @State private var devCode: String?
    @State private var isLoading = false
    @State private var errorMessage: String?

    enum Step { case phone, code }

    var body: some View {
        VStack(spacing: KuthuriLayout.sectionSpacing) {
            KuthuriCard {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Welcome to Kuthuri")
                        .font(KuthuriFonts.bold(22))
                        .foregroundStyle(KuthuriColors.bottleGreen)
                    Text("Sign in with your phone number.")
                        .font(KuthuriFonts.regular(14))
                        .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.7))
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }

            if step == .phone {
                VStack(spacing: 12) {
                    TextField("Phone number (e.g. +8801...)", text: $phone)
                        .keyboardType(.phonePad)
                        .textContentType(.telephoneNumber)
                        .font(KuthuriFonts.regular(15))
                        .padding()
                        .background(KuthuriColors.cream)
                        .clipShape(RoundedRectangle(cornerRadius: KuthuriLayout.cardRadius))

                    TextField("Name (optional)", text: $name)
                        .font(KuthuriFonts.regular(15))
                        .padding()
                        .background(KuthuriColors.cream)
                        .clipShape(RoundedRectangle(cornerRadius: KuthuriLayout.cardRadius))

                    KuthuriButton(title: "Send code", isLoading: isLoading) {
                        await requestCode()
                    }
                }
            } else {
                VStack(spacing: 12) {
                    TextField("6-digit code", text: $code)
                        .keyboardType(.numberPad)
                        .font(KuthuriFonts.regular(15))
                        .padding()
                        .background(KuthuriColors.cream)
                        .clipShape(RoundedRectangle(cornerRadius: KuthuriLayout.cardRadius))

                    if let devCode {
                        Text("Development code: \(devCode)")
                            .font(KuthuriFonts.regular(13))
                            .foregroundStyle(KuthuriColors.terracotta)
                    }

                    KuthuriButton(title: "Verify and sign in", isLoading: isLoading) {
                        await verifyCode()
                    }
                }
            }

            if let message = errorMessage {
                Text(message)
                    .font(KuthuriFonts.regular(14))
                    .foregroundStyle(KuthuriColors.terracotta)
                    .multilineTextAlignment(.center)
            }

            Spacer()
        }
        .padding()
        .background(KuthuriColors.cream)
        .navigationTitle("Sign in")
    }

    private func requestCode() async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do {
            let response = try await session.api.requestOtp(phone: phone)
            devCode = response.devCode
            step = .code
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func verifyCode() async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do {
            let response = try await session.api.verifyOtp(
                phone: phone,
                code: code,
                name: name.isEmpty ? nil : name
            )
            session.currentUser = response.user
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}

// Shared button styled with the bottle green primary color.
struct KuthuriButton: View {
    let title: String
    let isLoading: Bool
    let action: () async -> Void

    var body: some View {
        Button {
            Task { await action() }
        } label: {
            HStack {
                if isLoading {
                    ProgressView()
                        .tint(KuthuriColors.onPrimary)
                }
                Text(title)
                    .font(KuthuriFonts.semibold(15))
            }
            .frame(maxWidth: .infinity)
            .padding()
            .background(KuthuriColors.bottleGreen)
            .foregroundStyle(KuthuriColors.onPrimary)
            .clipShape(RoundedRectangle(cornerRadius: KuthuriLayout.cardRadius))
        }
        .disabled(isLoading)
    }
}

#Preview {
    LoginView()
        .environmentObject(AppSession())
}
