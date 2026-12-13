using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace RemindMeDesktopWidget;

public sealed record WidgetCredentials(string BaseUrl, string Token);

public sealed record WidgetTodo(string Title, string DueText);

public sealed class WidgetUnauthorizedException : Exception
{
}

public static class WidgetSettings
{
    private static readonly string SettingsPath = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "RemindMe",
        "desktop-widget.dat"
    );

    public static void Save(WidgetCredentials credentials)
    {
        var directory = Path.GetDirectoryName(SettingsPath)
            ?? throw new InvalidOperationException("Could not locate the widget settings folder.");
        Directory.CreateDirectory(directory);
        var data = JsonSerializer.SerializeToUtf8Bytes(credentials);
        var protectedData = ProtectedData.Protect(
            data,
            optionalEntropy: null,
            DataProtectionScope.CurrentUser
        );
        File.WriteAllBytes(SettingsPath, protectedData);
        CryptographicOperations.ZeroMemory(data);
    }

    public static WidgetCredentials? Load()
    {
        if (!File.Exists(SettingsPath))
        {
            return null;
        }

        var protectedData = File.ReadAllBytes(SettingsPath);
        var data = ProtectedData.Unprotect(
            protectedData,
            optionalEntropy: null,
            DataProtectionScope.CurrentUser
        );
        return JsonSerializer.Deserialize<WidgetCredentials>(data)
            ?? throw new InvalidDataException("The saved widget sign-in is invalid.");
    }

    public static void Clear()
    {
        if (File.Exists(SettingsPath))
        {
            File.Delete(SettingsPath);
        }
    }
}

public static class WidgetApi
{
    private static readonly HttpClient Client = new()
    {
        Timeout = TimeSpan.FromSeconds(60)
    };

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    public static string NormalizeBaseUrl(string value)
    {
        if (!Uri.TryCreate(value.Trim().TrimEnd('/'), UriKind.Absolute, out var uri) ||
            uri.Host.Length == 0 ||
            uri.UserInfo.Length != 0 ||
            uri.Query.Length != 0 ||
            uri.Fragment.Length != 0 ||
            uri.AbsolutePath != "/")
        {
            throw new ArgumentException("Enter a valid server URL without a path.");
        }

        var localHttp = uri.Scheme == Uri.UriSchemeHttp &&
            uri.Host is "localhost" or "127.0.0.1";
        if (uri.Scheme != Uri.UriSchemeHttps && !localHttp)
        {
            throw new ArgumentException("Use HTTPS for the server URL.");
        }

        return uri.GetLeftPart(UriPartial.Authority);
    }

    public static async Task<string> LoginAsync(
        string baseUrl,
        string username,
        string password
    )
    {
        using var response = await Client.PostAsJsonAsync(
            $"{baseUrl}/api/auth/widget-login",
            new { username, password }
        );
        var body = await response.Content.ReadAsStringAsync();
        if (!response.IsSuccessStatusCode)
        {
            throw new HttpRequestException(ReadError(body, response.StatusCode));
        }

        var result = JsonSerializer.Deserialize<WidgetLoginResponse>(body, JsonOptions);
        return !string.IsNullOrWhiteSpace(result?.Token)
            ? result.Token
            : throw new InvalidDataException("The server did not return a widget sign-in token.");
    }

    public static async Task<IReadOnlyList<WidgetTodo>> GetTodosAsync(
        WidgetCredentials credentials
    )
    {
        using var request = new HttpRequestMessage(
            HttpMethod.Get,
            $"{credentials.BaseUrl}/api/widget/todos"
        );
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", credentials.Token);
        using var response = await Client.SendAsync(request);
        var body = await response.Content.ReadAsStringAsync();

        if (response.StatusCode == HttpStatusCode.Unauthorized)
        {
            throw new WidgetUnauthorizedException();
        }
        if (!response.IsSuccessStatusCode)
        {
            throw new HttpRequestException(ReadError(body, response.StatusCode));
        }

        var items = JsonSerializer.Deserialize<List<TodoResponse>>(body, JsonOptions) ?? [];
        return items.Select(item => new WidgetTodo(
            item.Title ?? "Untitled to-do",
            item.DueAt?.ToLocalTime().ToString("MMM d, h:mm tt") ?? ""
        )).ToList();
    }

    private static string ReadError(string body, HttpStatusCode statusCode)
    {
        try
        {
            var error = JsonSerializer.Deserialize<ApiError>(body, JsonOptions)?.Error;
            if (!string.IsNullOrWhiteSpace(error))
            {
                return error;
            }
        }
        catch (JsonException)
        {
        }
        return $"The server could not complete the request (HTTP {(int)statusCode}).";
    }

    private sealed record WidgetLoginResponse(
        [property: JsonPropertyName("token")] string? Token
    );

    private sealed record TodoResponse(
        [property: JsonPropertyName("title")] string? Title,
        [property: JsonPropertyName("dueAt")] DateTimeOffset? DueAt
    );

    private sealed record ApiError(
        [property: JsonPropertyName("error")] string? Error
    );
}
