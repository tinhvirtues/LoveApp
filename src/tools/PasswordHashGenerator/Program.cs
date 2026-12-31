using Microsoft.AspNetCore.Identity;

if (args.Length != 1)
{
    Console.WriteLine("Cách dùng: dotnet run --project tools/PasswordHashGenerator -- \"MAT_KHAU_MOI\"");
    return;
}

var hasher = new PasswordHasher<object>();
var hash = hasher.HashPassword(new object(), args[0]);
Console.WriteLine(hash);
