import { Field } from "payload";

import { L } from "@/amerta/i18n/admin";
export const SEOFields: Field[] = [
    {
        name: "agentDiscovery",
        type: "checkbox",
        label: L("settings_letAiAgentsFindAndBrowse"),
        defaultValue: true,
        admin: {
            description: L("settings_listsTheShopAtWellKnownArdJsonAnd"),
        },
    },
    {
        name: "indexNow",
        type: "checkbox",
        label: L("settings_tellSearchEnginesAboutChangesRight"),
        defaultValue: false,
        admin: {
            description: L("settings_whenAProductPagePostOr"),
        },
    },
    {
        name: "indexNowKey",
        type: "text",
        label: L("label_indexnowKey"),
        admin: {
            readOnly: true,
            condition: (data) => !!data?.indexNow,
            description: L("settings_madeByTheStoreWhenIndexnow"),
        },
    },
    {
        name: "seoTitleTemplate",
        type: "text",
        label: L("label_seoTitleTemplate"),
        defaultValue: "%s | {siteName}",
        localized: true,
        admin: {
            description: L("settings_templateForPageTitlesUseS"),
        },
    },
    {
        name: "defaultSeoTitle",
        type: "text",
        label: L("label_defaultSeoTitle"),
        defaultValue: "",
        localized: true,
        admin: {
            description: L("settings_defaultTitleWhenNoSpecificTitle"),
        },
    },
    {
        name: "defaultSeoDescription",
        type: "textarea",
        label: L("label_defaultSeoDescription"),
        localized: true,
        admin: {
            description: L("settings_defaultDescriptionWhenNoSpecificDescription"),
        },
    },
    {
        name: "defaultSeoImage",
        type: "upload",
        label: L("label_defaultSeoImage"),
        relationTo: "media",
        admin: {
            description: L("settings_defaultImageForSocialMediaSharing"),
        },
    },
    {
        name: "defaultSeoPaginationTitle",
        type: "text",
        label: L("settings_defaultSeoPaginationTitle"),
        defaultValue: "%s - Page %d",
        localized: true,
        admin: {
            description: L("settings_donTAddSitenameHereItWill"),
        },
    },
    {
        name: "noIndex",
        type: "checkbox",
        label: L("label_noIndex"),
        defaultValue: false,
        admin: {
            description: L("settings_ifEnabledThisWebsiteWillBe"),
        },
    },
    {
        type: "collapsible",
        label: L("label_blogPage"),
        fields: [
            {
                name: "blogPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "Blog",
                admin: {
                    description: L("settings_seoTitleForTheBlogPage"),
                },
            },
            {
                name: "blogPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "Discover our latest articles and insights",
                admin: {
                    description: L("settings_seoDescriptionForTheBlogPage"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("label_createAccountPage"),
        fields: [
            {
                name: "createAccountPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "Create Account",
                admin: {
                    description: L("settings_seoTitleForTheCreateAccount"),
                },
            },
            {
                name: "createAccountPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "Create a new account to access your orders and manage your profile",
                admin: {
                    description: L("settings_seoDescriptionForTheCreateAccount"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("label_loginPage"),
        fields: [
            {
                name: "loginPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "Login",
                admin: {
                    description: L("settings_seoTitleForTheLoginPage"),
                },
            },
            {
                name: "loginPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "Sign in to your account to view orders and manage your information",
                admin: {
                    description: L("settings_seoDescriptionForTheLoginPage"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("label_recoverPasswordPage"),
        fields: [
            {
                name: "recoverPasswordPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "Recover Password",
                admin: {
                    description: L("settings_seoTitleForTheRecoverPassword"),
                },
            },
            {
                name: "recoverPasswordPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "Reset your password and regain access to your account",
                admin: {
                    description: L("settings_seoDescriptionForTheRecoverPassword"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("settings_resendVerificationEmailPage"),
        fields: [
            {
                name: "resendVerificationEmailPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "Resend Verification Email",
                admin: {
                    description: L("settings_seoTitleForTheResendVerification"),
                },
            },
            {
                name: "resendVerificationEmailPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "Request a new verification email to confirm your email address",
                admin: {
                    description: L("settings_seoDescriptionForTheResendVerification"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("label_resetPasswordPage"),
        fields: [
            {
                name: "resetPasswordPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "Reset Password",
                admin: {
                    description: L("settings_seoTitleForTheResetPassword"),
                },
            },
            {
                name: "resetPasswordPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "Create a new password for your account",
                admin: {
                    description: L("settings_seoDescriptionForTheResetPassword"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("label_verifyEmailPage"),
        fields: [
            {
                name: "verifyEmailPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "Verify Email",
                admin: {
                    description: L("settings_seoTitleForTheVerifyEmail"),
                },
            },
            {
                name: "verifyEmailPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "Verify your email address to complete your account setup",
                admin: {
                    description: L("settings_seoDescriptionForTheVerifyEmail"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("label_accountPage"),
        fields: [
            {
                name: "accountPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "My Account",
                admin: {
                    description: L("settings_seoTitleForTheAccountPage"),
                },
            },
            {
                name: "accountPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "Access your account information and settings",
                admin: {
                    description: L("settings_seoDescriptionForTheAccountPage"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("label_addressesPage"),
        fields: [
            {
                name: "addressesPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "My Addresses",
                admin: {
                    description: L("settings_seoTitleForTheAddressesPage"),
                },
            },
            {
                name: "addressesPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "Manage your saved addresses for faster checkout",
                admin: {
                    description: L("settings_seoDescriptionForTheAddressesPage"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("label_ordersPage"),
        fields: [
            {
                name: "ordersPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "My Orders",
                admin: {
                    description: L("settings_seoTitleForTheOrdersPage"),
                },
            },
            {
                name: "ordersPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "View your order history and tracking information",
                admin: {
                    description: L("settings_seoDescriptionForTheOrdersPage"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("label_profilePage"),
        fields: [
            {
                name: "profilePageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "My Profile",
                admin: {
                    description: L("settings_seoTitleForTheProfilePage"),
                },
            },
            {
                name: "profilePageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "Update your profile information and preferences",
                admin: {
                    description: L("settings_seoDescriptionForTheProfilePage"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("label_collectionsPage"),
        fields: [
            {
                name: "collectionsPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "Collections",
                admin: {
                    description: L("settings_seoTitleForTheCollectionsPage"),
                },
            },
            {
                name: "collectionsPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "Browse our curated collection of products",
                admin: {
                    description: L("settings_seoDescriptionForTheCollectionsPage"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("label_brandsPage"),
        fields: [
            {
                name: "brandsPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "Brands",
                admin: {
                    description: L("settings_seoTitleForTheBrandsPage"),
                },
            },
            {
                name: "brandsPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "Browse our curated collection of products",
                admin: {
                    description: L("settings_seoDescriptionForTheBrandsPage"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("label_productsPage"),
        fields: [
            {
                name: "productsPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "Products",
                admin: {
                    description: L("settings_seoTitleForTheProductsPage"),
                },
            },
            {
                name: "productsPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "Explore our full range of available products",
                admin: {
                    description: L("settings_seoDescriptionForTheProductsPage"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("label_productTagsPage"),
        fields: [
            {
                name: "productTagsPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "Product Tags",
                admin: {
                    description: L("settings_seoTitleForTheProductTags"),
                },
            },
            {
                name: "productTagsPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "Explore our full range of available product tags",
                admin: {
                    description: L("settings_seoDescriptionForTheProductTags"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("label_categoriesPage"),
        fields: [
            {
                name: "categoriesPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "Categories",
                admin: {
                    description: L("settings_seoTitleForTheCategoriesPage"),
                },
            },
            {
                name: "categoriesPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "Shop by category to find what you're looking for",
                admin: {
                    description: L("settings_seoDescriptionForTheCategoriesPage"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("label_tagsPage"),
        fields: [
            {
                name: "tagsPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "Tags",
                admin: {
                    description: L("settings_seoTitleForTheTagsPage"),
                },
            },
            {
                name: "tagsPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "Discover products by tags and topics",
                admin: {
                    description: L("settings_seoDescriptionForTheTagsPage"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("label_cartPage"),
        fields: [
            {
                name: "cartPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "Shopping Cart",
                admin: {
                    description: L("settings_seoTitleForTheCartPage"),
                },
            },
            {
                name: "cartPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "Review your items before checkout",
                admin: {
                    description: L("settings_seoDescriptionForTheCartPage"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("label_checkoutPage"),
        fields: [
            {
                name: "checkoutPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "Checkout",
                admin: {
                    description: L("settings_seoTitleForTheCheckoutPage"),
                },
            },
            {
                name: "checkoutPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "Complete your purchase securely",
                admin: {
                    description: L("settings_seoDescriptionForTheCheckoutPage"),
                },
            },
        ],
    },
    {
        type: "collapsible",
        label: L("label_logoutPage"),
        fields: [
            {
                name: "logoutPageTitle",
                type: "text",
                label: L("label_title"),
                localized: true,
                defaultValue: "Logout",
                admin: {
                    description: L("settings_seoTitleForTheLogoutPage"),
                },
            },
            {
                name: "logoutPageDescription",
                type: "textarea",
                label: L("label_description"),
                localized: true,
                defaultValue: "You have been successfully logged out",
                admin: {
                    description: L("settings_seoDescriptionForTheLogoutPage"),
                },
            },
        ],
    },
];
